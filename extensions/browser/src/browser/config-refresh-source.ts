import type { OConfig } from "o/plugin-sdk/config-contracts";
import {
  readRuntimeConfig as getRuntimeConfig,
  getRuntimeConfigSourceSnapshot,
} from "o/plugin-sdk/runtime-config-snapshot";

export function loadBrowserConfigForRuntimeRefresh(): OConfig {
  return getRuntimeConfigSourceSnapshot() ?? getRuntimeConfig();
}
