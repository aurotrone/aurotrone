import { isOMainPromptSurface } from "../plugins/agent-prompt-surface-kind.js";
import type { AgentPromptSurfaceKind } from "../plugins/types.js";
import { isAcpSessionKey, isSubagentSessionKey } from "../routing/session-key.js";

export function buildOToolFallbackText(params: { surface: AgentPromptSurfaceKind }): string {
  if (isOMainPromptSurface(params.surface)) {
    return "The active runtime provides the available Aurotrone tools directly. Use only exposed tools; names are case-sensitive.";
  }

  return "No Aurotrone tool list is injected for this runtime prompt surface. Use only tools exposed directly by the active backend.";
}

export function resolveAgentPromptSurfaceForSessionKey(
  sessionKey?: string,
): AgentPromptSurfaceKind {
  if (sessionKey && isAcpSessionKey(sessionKey)) {
    return "acp_backend";
  }
  return sessionKey && isSubagentSessionKey(sessionKey) ? "subagent" : "o_main";
}
