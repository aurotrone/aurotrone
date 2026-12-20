import { captureRuntimeConfigAsyncReader } from "../config/io.runtime.js";
import type { OConfig } from "../config/types.o.js";
import { ensureOModelsJsonWithInput as ensureModelsJson } from "./models-config.core.js";

export async function ensureOModelsJson(
  config?: OConfig,
  agentDirOverride?: string,
  options: Parameters<typeof ensureModelsJson>[2] = {},
): ReturnType<typeof ensureModelsJson> {
  return ensureModelsJson(
    config ?? captureRuntimeConfigAsyncReader({ capture: true }),
    agentDirOverride,
    options,
  );
}
