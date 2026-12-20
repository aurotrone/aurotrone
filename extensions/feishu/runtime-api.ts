export type {
  ChannelGroupContext,
  ChannelMessageActionName,
  ChannelMeta,
  ChannelOutboundAdapter,
  ChannelPlugin,
  HistoryEntry,
  OConfig,
  OPluginApi,
  OutboundIdentity,
  PluginRuntime,
  ReplyPayload,
} from "o/plugin-sdk/core";
export type { OConfig as AurotroneConfig } from "o/plugin-sdk/core";
export type RuntimeEnv = {
  log: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
  exit: (code: number) => void;
};
export {
  evaluateSupplementalContextVisibility,
  resolveChannelContextVisibilityMode,
} from "o/plugin-sdk/context-visibility-runtime";
export { normalizeAgentId } from "o/plugin-sdk/routing";
export { setFeishuRuntime } from "./src/runtime.js";
