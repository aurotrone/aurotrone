import type { OConfig } from "../../config/types.o.js";

const replyConfigRuntimeModes = new WeakMap<OConfig, "fast" | "full">();

export function markReplyConfigRuntimeMode<T extends OConfig>(
  config: T,
  runtimeMode: "fast" | "full",
): T {
  replyConfigRuntimeModes.set(config, runtimeMode);
  return config;
}

export function isCompleteReplyConfig(config: unknown): config is OConfig {
  return Boolean(
    config && typeof config === "object" && replyConfigRuntimeModes.has(config as OConfig),
  );
}

export function usesFullReplyRuntime(config: unknown): boolean {
  if (!config || typeof config !== "object") {
    return false;
  }
  const mode = replyConfigRuntimeModes.get(config as OConfig);
  return mode === "full";
}
