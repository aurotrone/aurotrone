import { loadOPlugins } from "./loader-runtime-load.js";
import type { PluginLoadOptions } from "./loader-types.js";
export { resolveCompatibleRuntimePluginRegistry } from "./active-runtime-registry.js";
export {
  clearPluginRegistryLoadCache,
  isPluginRegistryLoadInFlight,
  resolvePluginRegistryLoadCacheKey,
} from "./loader-cache.js";
export {
  resolveRuntimePluginRegistry,
  isAsyncPluginRegistryLoadBlocked,
  acquirePluginRegistryForInspection,
  loadAndActivateRootPluginRegistry,
  loadOPluginsAsync,
} from "./loader-runtime-load.js";

export function loadPluginRegistryHandle(options: PluginLoadOptions = {}) {
  return loadOPlugins({ ...options, activate: false });
}

export async function loadOPluginCliRegistry(options: PluginLoadOptions = {}) {
  return loadOPlugins({
    ...options,
    mode: "cli-metadata",
    activate: false,
  });
}

export { loadOPlugins };
export type { PluginLoadOptions };
