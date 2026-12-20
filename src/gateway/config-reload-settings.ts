import type { GatewayReloadMode } from "../config/types.gateway.js";
import type { OConfig } from "../config/types.o.js";

export function resolveGatewayReloadSettings(
  cfg: OConfig,
  debounceMs = 300,
): { mode: GatewayReloadMode; debounceMs: number } {
  return { mode: cfg.gateway?.reload?.mode === "off" ? "off" : "hybrid", debounceMs };
}
