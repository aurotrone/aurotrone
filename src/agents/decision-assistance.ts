import type { OConfig } from "../config/types.o.js";
import { resolveDecisionModelSetting } from "./decision-model-setting.js";

export function isDecisionAssistanceEligible(config: OConfig, agentId: string): boolean {
  return (
    config.agents?.defaults?.experimental?.decisionAssistance === true &&
    resolveDecisionModelSetting(config, agentId) !== undefined
  );
}
