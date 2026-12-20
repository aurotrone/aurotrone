import type { OConfig } from "../config/types.o.js";
import { prepareAgentToolSurfacePresentation } from "./tool-surface-model-plan.js";

export function createToolSurfacePresentationForTest(
  config: OConfig = { tools: { codeMode: false, toolSearch: false } },
) {
  return prepareAgentToolSurfacePresentation({
    config,
    toolsEnabled: true,
    isRawModelRun: false,
    forceDirectMessageTool: false,
  });
}
