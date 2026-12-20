import os from "node:os";
import path from "node:path";
import { resolvePluginConfigObject } from "o/plugin-sdk/plugin-config-runtime";
import type { OConfig } from "o/plugin-sdk/plugin-entry";
import { resolveStateDir } from "o/plugin-sdk/state-paths";
import { resolveUserPath } from "./utils.js";

export function resolveDefaultVoiceCallStoreDir(env: NodeJS.ProcessEnv = process.env): string {
  return path.join(resolveStateDir(env), "voice-calls");
}

function getVoiceCallConfigStore(config: OConfig): string {
  for (const pluginId of ["voice-call", "@aurotrone/voice-call"]) {
    const store = resolvePluginConfigObject(config, pluginId)?.store;
    if (typeof store === "string" && store.trim()) {
      return store.trim();
    }
  }
  return "";
}

export function resolveVoiceCallStorePath(params: {
  config: OConfig;
  env: NodeJS.ProcessEnv;
}): string {
  const configuredStore = getVoiceCallConfigStore(params.config);
  if (configuredStore) {
    return resolveUserPath(configuredStore, () => params.env.HOME?.trim() || os.homedir());
  }
  return resolveDefaultVoiceCallStoreDir(params.env);
}
