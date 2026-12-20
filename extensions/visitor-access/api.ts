import type { OPluginApi } from "o/plugin-sdk/plugin-entry";

export {
  buildPluginConfigSchema,
  definePluginEntry,
  type AnyAgentTool,
  type OPluginApi,
  type OPluginToolContext,
  type PluginLogger,
} from "o/plugin-sdk/plugin-entry";
export type { PluginStateKeyedStore } from "o/plugin-sdk/plugin-state-runtime";
export { createPluginRuntimeStore, type PluginRuntime } from "o/plugin-sdk/runtime-store";

export type PluginGatewayAccessAuthority = NonNullable<
  ReturnType<Parameters<OPluginApi["registerGatewayAccessPolicy"]>[0]["authorize"]>
>;

export type VisitorGrantLifetime = Parameters<
  Extract<
    Parameters<OPluginApi["registerGatewayAccessPolicy"]>[0],
    { version: 2 }
  >["bindLifetime"]
>[0];

export type VisitorGrantStopOutcome = Awaited<ReturnType<VisitorGrantLifetime["terminateGrant"]>>;
