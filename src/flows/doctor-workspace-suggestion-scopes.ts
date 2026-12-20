import { listAgentIds, resolveAgentWorkspaceDir } from "../agents/agent-scope.js";
import type { OConfig } from "../config/types.o.js";

type DoctorWorkspaceSuggestionScope = {
  agentId: string;
  workspaceDir: string;
  labelAgent: boolean;
};

export function resolveDoctorWorkspaceSuggestionScopes(
  cfg: OConfig,
): DoctorWorkspaceSuggestionScope[] {
  const agentIds = listAgentIds(cfg);
  const labelAgent = agentIds.length > 1;
  return agentIds.map((agentId) => ({
    agentId,
    workspaceDir: resolveAgentWorkspaceDir(cfg, agentId),
    labelAgent,
  }));
}
