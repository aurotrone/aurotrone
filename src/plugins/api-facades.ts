import { bindPluginCliProgram } from "./cli-callback-binding.js";
import { pluginInstanceState, type PluginInstanceHandle } from "./plugin-instance-scope.js";
import type { OPluginCliRegistrar } from "./plugin-registration.types.js";
import type { OPluginApi } from "./types.js";

type PluginApiFacadeFields = Pick<
  OPluginApi,
  "agent" | "lifecycle" | "runContext" | "session"
>;
type PluginApiFacadeSource = OPluginApi["session"]["state"] &
  OPluginApi["session"]["workflow"] &
  OPluginApi["session"]["controls"] &
  OPluginApi["agent"]["events"] &
  Pick<OPluginApi["agent"], "registerSubagentProfile"> &
  OPluginApi["runContext"] &
  Pick<OPluginApi["lifecycle"], "registerRuntimeLifecycle">;

export type OPluginApiWithoutFacades = Omit<OPluginApi, keyof PluginApiFacadeFields> &
  PluginApiFacadeSource;

const identitySensitiveRegistrations = new Set([
  "registerDecisionProvider",
  "registerGatewayAccessPolicy",
  "registerRepositoryIntegration",
  "registerHttpRoute",
  "registerImageGenerationProvider",
  "registerMediaUnderstandingProvider",
  "registerMigrationProvider",
  "registerMusicGenerationProvider",
  "registerRealtimeTranscriptionProvider",
  "registerRealtimeVoiceProvider",
  "registerSpeechProvider",
  "registerTranscriptSourceProvider",
  "registerVideoGenerationProvider",
  "registerWebFetchProvider",
  "registerWebSearchProvider",
]);

export function attachPluginApiFacades(api: OPluginApiWithoutFacades): OPluginApi {
  const {
    emitAgentEvent,
    registerSubagentProfile,
    setRunContext,
    getRunContext,
    clearRunContext,
    registerSessionAction,
    sendSessionAttachment,
    scheduleSessionTurn,
    unscheduleSessionTurnsByTag,
    steerActiveRun,
    ...retained
  } = api;
  return {
    ...retained,
    session: {
      state: { registerSessionExtension: api.registerSessionExtension },
      workflow: {
        enqueueNextTurnInjection: api.enqueueNextTurnInjection,
        steerActiveRun,
        registerSessionSchedulerJob: api.registerSessionSchedulerJob,
        sendSessionAttachment,
        scheduleSessionTurn,
        unscheduleSessionTurnsByTag,
      },
      controls: {
        registerSessionAction,
        registerControlUiDescriptor: api.registerControlUiDescriptor,
      },
    },
    agent: {
      ...(registerSubagentProfile ? { registerSubagentProfile } : {}),
      events: {
        registerAgentEventSubscription: api.registerAgentEventSubscription,
        emitAgentEvent,
      },
    },
    runContext: { setRunContext, getRunContext, clearRunContext },
    lifecycle: { registerRuntimeLifecycle: api.registerRuntimeLifecycle },
  };
}

export function proxyPluginApiMethods(
  api: OPluginApi,
  handler: Pick<ProxyHandler<object>, "get">,
): OPluginApi {
  const proxy = <T extends object>(target: T): T => new Proxy<T>(target, handler);
  return proxy({
    ...api,
    session: {
      state: proxy(api.session.state),
      workflow: proxy(api.session.workflow),
      controls: proxy(api.session.controls),
    },
    agent: proxy({ ...api.agent, events: proxy(api.agent.events) }),
    runContext: proxy(api.runContext),
    lifecycle: {
      ...api.lifecycle,
      registerRuntimeLifecycle: proxy(api.lifecycle).registerRuntimeLifecycle,
    },
  });
}

export function instrumentPluginInstanceApi(
  api: OPluginApi,
  instance?: PluginInstanceHandle,
): OPluginApi {
  if (!instance) {
    return api;
  }
  api.lifecycle = { ...api.lifecycle, ...instance.lifecycle };
  const instrumented = proxyPluginApiMethods(api, {
    get: (target, key, receiver) => {
      const value = Reflect.get(target, key, receiver);
      if (
        typeof value !== "function" ||
        typeof key !== "string" ||
        (!key.startsWith("register") && key !== "on" && key !== "onConversationBindingResolved")
      ) {
        return value;
      }
      if (key === "registerCli" || key === "registerNodeCliFeature") {
        return (registrar: OPluginCliRegistrar, ...options: unknown[]) =>
          instance.run(() =>
            Reflect.apply(value, target, [
              instance.wrap(async (context: Parameters<OPluginCliRegistrar>[0]) => {
                const [{ withPluginCliServiceScheduler }, { toPluginCommandFailure }] =
                  await Promise.all([
                    import("./cli-service-scheduler.js"),
                    import("../cli/failure-output.js"),
                  ]);
                return withPluginCliServiceScheduler(instance, () => {
                  bindPluginCliProgram(context.program, toPluginCommandFailure);
                  return registrar(context);
                });
              }),
              ...options.map((option) => instance.wrap(option)),
            ]),
          );
      }
      return (...args: unknown[]) =>
        instance.run(() =>
          Reflect.apply(
            value,
            target,
            key === "registerTool"
              ? args
              : args.map((arg) =>
                  identitySensitiveRegistrations.has(key)
                    ? instance.adopt(arg)
                    : instance.wrap(arg),
                ),
          ),
        );
    },
  });
  pluginInstanceState.values.setHost(instrumented, instance);
  return instrumented;
}
