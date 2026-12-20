import type { OConfig } from "o/plugin-sdk/config-contracts";
import { resolveOptionalIntegerOption } from "o/plugin-sdk/number-runtime";
import { readRuntimeConfig as getRuntimeConfig } from "o/plugin-sdk/runtime-config-snapshot";

export function resolveRuntimeImageSanitization(
  getConfig: () => OConfig = getRuntimeConfig,
): { maxDimensionPx: number } | undefined {
  const maxDimensionPx = resolveOptionalIntegerOption(
    getConfig().agents?.defaults?.imageMaxDimensionPx,
    { min: 1 },
  );
  if (maxDimensionPx === undefined) {
    return undefined;
  }
  return { maxDimensionPx };
}
