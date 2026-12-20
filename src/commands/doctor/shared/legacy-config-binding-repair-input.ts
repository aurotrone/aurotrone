import { isRecord } from "@aurotrone/normalization-core/record-coerce";
import { listAgentIds } from "../../../agents/agent-roster.js";
import type { OConfig } from "../../../config/types.o.js";

export function resolveChannelAccountBindingRepairInput(cfg: OConfig) {
  const agentIds = new Set(listAgentIds(cfg));
  const bindings = cfg.bindings === undefined ? [] : cfg.bindings;
  if (
    agentIds.size < 2 ||
    cfg.plugins?.enabled === false ||
    !Array.isArray(bindings) ||
    !bindings.every(
      (binding) =>
        isRecord(binding) &&
        isRecord(binding.match) &&
        typeof binding.agentId === "string" &&
        binding.agentId.trim().length > 0 &&
        typeof binding.match.channel === "string" &&
        (binding.match.accountId === undefined || typeof binding.match.accountId === "string"),
    )
  ) {
    return undefined;
  }
  return { agentIds, bindings };
}
