import { parseProviderModelRef } from "@aurotrone/model-catalog-core/model-catalog-refs";
import type { OConfig } from "../config/types.o.js";
import { listAgentEntries, resolveAgentConfig } from "./agent-scope-config.js";

export function resolveDecisionModelSetting(config: OConfig, agentId?: string) {
  const value =
    (agentId ? resolveAgentConfig(config, agentId)?.decisionModel : undefined) ??
    config.agents?.defaults?.decisionModel;
  return value ? (parseProviderModelRef(value) ?? undefined) : undefined;
}

export function getConfiguredDecisionProviderIds(config: OConfig): string[] {
  const refs = [
    config.agents?.defaults?.decisionModel,
    ...listAgentEntries(config).map((entry) => entry.decisionModel),
  ];
  return [
    ...new Set(
      refs.flatMap((ref) => {
        const selection = ref ? parseProviderModelRef(ref) : null;
        return selection ? [selection.provider] : [];
      }),
    ),
  ];
}
