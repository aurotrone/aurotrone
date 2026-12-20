import type { OConfig } from "../../config/types.o.js";

export function createPerSenderSessionConfig(
  overrides: Partial<NonNullable<OConfig["session"]>> = {},
): NonNullable<OConfig["session"]> {
  return {
    mainKey: "main",
    scope: "per-sender",
    ...overrides,
  };
}
