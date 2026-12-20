import type { PluginRuntime } from "o/plugin-sdk/channel-core";
import { createPluginRuntimeStore } from "o/plugin-sdk/runtime-store";

export const {
  setRuntime: setDiscordRuntime,
  tryGetRuntime: getOptionalDiscordRuntime,
  getRuntime: getDiscordRuntime,
} = createPluginRuntimeStore<PluginRuntime>({
  pluginId: "discord",
  errorMessage: "Discord runtime not initialized",
});
