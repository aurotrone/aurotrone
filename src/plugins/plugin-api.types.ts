import type {
  AgentHarness,
  AgentHarnessImplementation,
  AgentHarnessLegacyImplementation,
  AgentHarnessV3,
  AgentHarnessRegistrationOptions,
} from "../agents/harness/types.js";
import type { AnyAgentTool } from "../agents/tools/common.js";
import type { OConfig } from "../config/types.o.js";
import type { OperatorScope } from "../gateway/operator-scopes.js";
import type { GatewayRequestHandlerOptions } from "../gateway/server-methods/types.js";
import type { InternalHookHandler } from "../hooks/internal-hook-types.js";
import type { StorageProvider } from "../storage/types.js";
import type {
  AgentToolResultMiddleware,
  AgentToolResultMiddlewareOptions,
} from "./agent-tool-result-middleware-types.js";
import type { PluginCapabilityCatalogHostContext } from "./capability-catalog-context.types.js";
import type {
  ImageGenerationProviderPlugin,
  MediaUnderstandingProviderPlugin,
  MusicGenerationProviderPlugin,
  RealtimeTranscriptionProviderPlugin,
  RealtimeVoiceProviderPlugin,
  SpeechProviderPlugin,
  TranscriptSourceProvider,
  VideoGenerationProviderPlugin,
  WorkerProvider,
} from "./capability-provider.types.js";
import type { CliBackendPlugin } from "./cli-backend.types.js";
import type { PluginConversationBindingResolvedEvent } from "./conversation-binding.types.js";
import type {
  PluginGatewayAccessPolicy,
  PluginGatewayAccessPolicyV2,
} from "./gateway-access-policy.types.js";
import type {
  PluginHookHandlerMap,
  PluginHookName,
  PluginHookRegistrationOptions,
} from "./hook-types.js";
import type {
  PluginAgentEventEmitParams,
  PluginAgentEventEmitResult,
  PluginAgentEventSubscriptionRegistration,
  PluginControlUiDescriptor,
  PluginJsonValue,
  PluginNextTurnInjection,
  PluginNextTurnInjectionEnqueueResult,
  PluginRunContextGetParams,
  PluginRunContextPatch,
  PluginRuntimeLifecycleRegistration,
  PluginSessionActionRegistration,
  PluginSessionAttachmentParams,
  PluginSessionAttachmentResult,
  PluginSessionSchedulerJobHandle,
  PluginSessionSchedulerJobRegistration,
  PluginSessionExtensionRegistration,
  PluginSessionTurnScheduleParams,
  PluginSessionTurnUnscheduleByTagParams,
  PluginSessionTurnUnscheduleByTagResult,
  PluginToolMetadataRegistration,
  PluginTrustedToolPolicyRegistration,
} from "./host-hooks.js";
import type { PluginLogger } from "./logger-types.js";
import type {
  MigrationProviderPlugin,
  PluginConfigMigration,
  PluginSetupAutoEnableProbe,
} from "./migration-provider.types.js";
import type { OPluginCommandDefinition } from "./plugin-command.types.js";
import type {
  OPluginChannelRegistration,
  OPluginCliRegistrationOptions,
  OPluginCliRegistrar,
  OGatewayDiscoveryService,
  OPluginHttpRouteParams,
  OPluginNodeCliFeatureOptions,
  OPluginNodeInvokePolicy,
  OPluginReloadRegistration,
  OPluginSecurityAuditCollector,
  OPluginService,
  OPluginServiceV2,
  OPluginServiceV3,
  PluginInteractiveHandlerRegistration,
  PluginRegistrationMode,
  WidgetPresenter,
} from "./plugin-registration.types.js";
import type { UnifiedModelCatalogProviderPlugin } from "./provider-catalog.types.js";
import type { ProviderPlugin } from "./provider-plugin.types.js";
import type {
  ContextEngineFactory,
  LearnContribution,
  MemoryCorpusSupplement,
  MemoryPluginCapability,
  MemoryPromptSectionBuilder,
  MemoryPromptSectionParams,
} from "./registry-contribution-types.js";
import type { PluginRuntime } from "./runtime/types.js";
import type { SessionCatalogProvider } from "./session-catalog.js";
import type {
  OPluginHookOptions,
  OPluginToolFactory,
  OPluginToolOptions,
} from "./tool-types.js";
import type { OPluginNodeHostCommand } from "./types.node-host.js";
import type { WebFetchProviderPlugin, WebSearchProviderPlugin } from "./web-provider-types.js";

type AnyChannelPlugin = import("../channels/plugins/types.plugin.js").AnyChannelPlugin;

type ChannelPluginForGatewayVersion<Version extends 1 | 2> = Omit<
  import("../channels/plugins/types.plugin.js").ChannelPlugin,
  "gateway"
> & {
  gateway?: Extract<NonNullable<AnyChannelPlugin["gateway"]>, { apiVersion?: Version }>;
};

type ChannelRegistrationForGatewayVersion<Version extends 1 | 2> =
  | ChannelPluginForGatewayVersion<Version>
  | OPluginChannelRegistration<ChannelPluginForGatewayVersion<Version>>;

type OPluginSessionStateApi = {
  registerSessionExtension: (extension: PluginSessionExtensionRegistration) => void;
};

export type PluginActiveRunSteerParams = {
  sessionKey: string;
  text: string;
  displayText?: string;
  idempotencyKey?: string;
};

export type PluginActiveRunSteerResult =
  | { steered: true; runId?: string }
  | { steered: false; reason: string };

type OPluginSessionWorkflowApi = {
  enqueueNextTurnInjection: (
    injection: PluginNextTurnInjection,
  ) => Promise<PluginNextTurnInjectionEnqueueResult>;
  steerActiveRun: (params: PluginActiveRunSteerParams) => Promise<PluginActiveRunSteerResult>;
  registerSessionSchedulerJob: (
    job: PluginSessionSchedulerJobRegistration,
  ) => PluginSessionSchedulerJobHandle | undefined;
  sendSessionAttachment: (
    params: PluginSessionAttachmentParams,
  ) => Promise<PluginSessionAttachmentResult>;
  scheduleSessionTurn: (
    params: PluginSessionTurnScheduleParams,
  ) => Promise<PluginSessionSchedulerJobHandle | undefined>;
  unscheduleSessionTurnsByTag: (
    params: PluginSessionTurnUnscheduleByTagParams,
  ) => Promise<PluginSessionTurnUnscheduleByTagResult>;
};

type OPluginSessionControlsApi = {
  registerSessionAction: (action: PluginSessionActionRegistration) => void;
  registerControlUiDescriptor: (descriptor: PluginControlUiDescriptor) => void;
};

type OPluginAgentEventsApi = {
  registerAgentEventSubscription: (subscription: PluginAgentEventSubscriptionRegistration) => void;
  emitAgentEvent: (params: PluginAgentEventEmitParams) => PluginAgentEventEmitResult;
};

type OPluginLifecycleApi = Partial<
  import("./plugin-instance.types.js").PluginInstanceLifecycle
> & {
  registerRuntimeLifecycle: (lifecycle: PluginRuntimeLifecycleRegistration) => void;
};

/**
 * Main registration API injected into native plugin entry files.
 * @experimental All plugin APIs are experimental. Pin and test Aurotrone host versions.
 * @see https://docs.o.ai/plugins/sdk-overview#api-stability
 */
export type OPluginApi = {
  inlineView: (
    viewId: string,
    payload: import("./host-hook-json.js").PluginJsonValue,
    options: { version: number; summary: string },
  ) => import("./inline-view.js").PluginInlineViewResult;
  id: string;
  name: string;
  version?: string;
  description?: string;
  source: string;
  readonly runtimeSource?: string;
  rootDir?: string;
  registrationMode: PluginRegistrationMode;
  config: OConfig;
  pluginConfig?: Record<string, unknown>;
  runtime: PluginRuntime;
  logger: PluginLogger;
  metrics?: import("./plugin-metrics.js").PluginMetricsApi;
  session: {
    state: OPluginSessionStateApi;
    workflow: OPluginSessionWorkflowApi;
    controls: OPluginSessionControlsApi;
  };
  agent: {
    registerSubagentProfile?: (
      profile: import("./subagent-profile.types.js").PluginSubagentProfile,
    ) => void;
    events: OPluginAgentEventsApi;
  };
  runContext: {
    setRunContext: (patch: PluginRunContextPatch) => boolean;
    getRunContext: (params: PluginRunContextGetParams) => PluginJsonValue | undefined;
    clearRunContext: (params: { runId: string; namespace?: string }) => void;
  };
  lifecycle: OPluginLifecycleApi;
  registerTool: (
    tool: AnyAgentTool | OPluginToolFactory | OPluginToolFactory<2>,
    opts?: OPluginToolOptions,
  ) => void;
  registerHook: (
    events: string | string[],
    handler: InternalHookHandler,
    opts?: OPluginHookOptions,
  ) => void;
  registerHttpRoute: (params: OPluginHttpRouteParams) => void;
  registerWidgetPresenter: (presenter: WidgetPresenter) => void;
  registerMcpServerConnectionResolver: (
    resolver: import("./types.mcp-connection.js").OPluginMcpServerConnectionResolver,
  ) => void;
  registerChannel: {
    (registration: ChannelRegistrationForGatewayVersion<1>): void;
    (registration: ChannelRegistrationForGatewayVersion<2>): void;
    (registration: OPluginChannelRegistration<AnyChannelPlugin> | AnyChannelPlugin): void;
  };
  registerGatewayMethod: (
    method: string,
    handler: (opts: GatewayRequestHandlerOptions) => unknown,
    opts?: {
      scope?: OperatorScope;
      profileAccess?: "independent" | "required";
      sessionAccess?: import("../gateway/methods/descriptor.js").GatewayMethodSessionAccess;
      shareKey?: import("../gateway/methods/descriptor.js").GatewayReadSharing["shareKey"];
      shareInvalidationEvents?: readonly string[];
      shareMaxAgeMs?: number;
    },
  ) => void;
  registerRepositoryIntegration: (
    integration: import("./repository-integration.types.js").RepositoryIntegration,
  ) => void;
  registerGatewayAccessPolicy: (
    policy: PluginGatewayAccessPolicy | PluginGatewayAccessPolicyV2,
  ) => void;
  registerSessionCatalog: (provider: SessionCatalogProvider) => void;
  registerCli: (
    registrar: OPluginCliRegistrar,
    opts?: OPluginCliRegistrationOptions,
  ) => void;
  registerNodeCliFeature: (
    registrar: OPluginCliRegistrar,
    opts?: OPluginNodeCliFeatureOptions,
  ) => void;
  registerReload: (registration: OPluginReloadRegistration) => void;
  registerNodeHostCommand: (command: OPluginNodeHostCommand) => void;
  registerNodeInvokePolicy: (policy: OPluginNodeInvokePolicy) => void;
  registerSecurityAuditCollector: (collector: OPluginSecurityAuditCollector) => void;
  registerService: {
    (service: OPluginService): void;
    (service: OPluginServiceV2): void;
    (service: OPluginServiceV3): void;
    (service: OPluginService | OPluginServiceV2 | OPluginServiceV3): void;
  };
  registerGatewayDiscoveryService: (service: OGatewayDiscoveryService) => void;
  registerCliBackend: (backend: CliBackendPlugin) => void;
  registerConfigMigration: (migrate: PluginConfigMigration) => void;
  registerMigrationProvider: (provider: MigrationProviderPlugin) => void;
  registerAutoEnableProbe: (probe: PluginSetupAutoEnableProbe) => void;
  registerProvider: (provider: ProviderPlugin) => void;
  registerWorkerProvider: (provider: WorkerProvider) => void;
  registerStorageProvider: (provider: StorageProvider) => void;
  registerModelCatalogProvider: (provider: UnifiedModelCatalogProviderPlugin) => void;
  registerEmbeddingProvider: (
    adapter: import("./embedding-providers.js").EmbeddingProviderAdapter,
  ) => void;
  registerSpeechProvider: (
    provider:
      | SpeechProviderPlugin
      | ((context: PluginCapabilityCatalogHostContext) => SpeechProviderPlugin),
  ) => void;
  registerRealtimeTranscriptionProvider: (
    provider:
      | RealtimeTranscriptionProviderPlugin
      | ((context: PluginCapabilityCatalogHostContext) => RealtimeTranscriptionProviderPlugin),
  ) => void;
  registerRealtimeVoiceProvider: (
    provider:
      | RealtimeVoiceProviderPlugin
      | ((context: PluginCapabilityCatalogHostContext) => RealtimeVoiceProviderPlugin),
  ) => void;
  registerMediaUnderstandingProvider: (provider: MediaUnderstandingProviderPlugin) => void;
  registerTranscriptSourceProvider: (provider: TranscriptSourceProvider) => void;
  registerImageGenerationProvider: (provider: ImageGenerationProviderPlugin) => void;
  registerVideoGenerationProvider: (provider: VideoGenerationProviderPlugin) => void;
  registerMusicGenerationProvider: (provider: MusicGenerationProviderPlugin) => void;
  registerWebFetchProvider: (provider: WebFetchProviderPlugin) => void;
  registerWebSearchProvider: (provider: WebSearchProviderPlugin) => void;
  registerInteractiveHandler: (registration: PluginInteractiveHandlerRegistration) => void;
  onConversationBindingResolved: (
    handler: (event: PluginConversationBindingResolvedEvent) => void | Promise<void>,
  ) => void;
  registerCommand: (command: OPluginCommandDefinition) => void;
  registerContextEngine: (id: string, factory: ContextEngineFactory) => void;
  registerDecisionProvider: (
    provider:
      | import("../decisions/provider-types.js").DecisionProviderV1
      | import("../decisions/provider-types.js").DecisionProviderV2,
  ) => void;
  registerAgentHarness: {
    (
      harness: AgentHarnessLegacyImplementation<AgentHarness>,
      options?: AgentHarnessRegistrationOptions,
    ): void;
    (harness: AgentHarnessV3, options?: AgentHarnessRegistrationOptions): void;
    (harness: AgentHarnessImplementation, options?: AgentHarnessRegistrationOptions): void;
  };
  registerAgentToolResultMiddleware: (
    handler: AgentToolResultMiddleware,
    options?: AgentToolResultMiddlewareOptions,
  ) => void;
  /**
   * Register plugin-owned session state that can be projected into Gateway session rows.
   * @deprecated Use `api.session.state.registerSessionExtension(...)`.
   */
  registerSessionExtension: OPluginSessionStateApi["registerSessionExtension"];
  /**
   * Queue one plugin-owned context injection for the next agent turn in a session.
   * @deprecated Use `api.session.workflow.enqueueNextTurnInjection(...)`.
   */
  enqueueNextTurnInjection: OPluginSessionWorkflowApi["enqueueNextTurnInjection"];
  registerTrustedToolPolicy: (policy: PluginTrustedToolPolicyRegistration) => void;
  registerToolMetadata: (metadata: PluginToolMetadataRegistration) => void;
  /**
   * Register a generic Control UI contribution descriptor.
   * @deprecated Use `api.session.controls.registerControlUiDescriptor(...)`.
   */
  registerControlUiDescriptor: OPluginSessionControlsApi["registerControlUiDescriptor"];
  /**
   * Register cleanup hooks for plugin-owned host state and background work.
   * @deprecated Use `api.lifecycle.registerRuntimeLifecycle(...)`.
   */
  registerRuntimeLifecycle: OPluginLifecycleApi["registerRuntimeLifecycle"];
  /**
   * Subscribe to sanitized agent events through the host-owned plugin lifecycle.
   * @deprecated Use `api.agent.events.registerAgentEventSubscription(...)`.
   */
  registerAgentEventSubscription: OPluginAgentEventsApi["registerAgentEventSubscription"];
  /**
   * Register cleanup metadata for a plugin-owned session scheduler job.
   * This does not schedule work or create task records; it only lets the host
   * clean external scheduler state during reset/delete/disable.
   *
   * @deprecated Use `api.session.workflow.registerSessionSchedulerJob(...)`.
   */
  registerSessionSchedulerJob: OPluginSessionWorkflowApi["registerSessionSchedulerJob"];
  registerMemoryCapability: (capability: MemoryPluginCapability) => void;
  registerLearnContribution: (contribution: LearnContribution) => void;
  registerMemoryPromptSupplement: (builder: MemoryPromptSectionBuilder) => void;
  registerMemoryPromptPreparation: (
    prepare: (params: MemoryPromptSectionParams) => Promise<readonly string[]>,
  ) => void;
  registerMemoryCorpusSupplement: (supplement: MemoryCorpusSupplement) => void;
  resolvePath: (input: string) => string;
  on: <K extends PluginHookName>(
    hookName: K,
    handler: PluginHookHandlerMap[K],
    opts?: PluginHookRegistrationOptions<K>,
  ) => void;
};
