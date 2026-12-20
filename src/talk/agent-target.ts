import { resolveAmbientOwnerAgentId } from "../agents/agent-scope-config.js";
import { resolveSessionAgentId } from "../agents/agent-scope.js";
import { resolvePersistedSessionStoreOwnerForKey } from "../config/sessions/session-store-owner.js";
import type { OConfig } from "../config/types.o.js";
import { normalizeAgentId, parseAgentSessionKey } from "../routing/session-key.js";

export function resolveTalkSessionAgentId(
  config: OConfig,
  sessionKey?: string | null,
): string {
  const normalizedSessionKey = sessionKey ?? undefined;
  const scopedAgentId = parseAgentSessionKey(normalizedSessionKey)?.agentId;
  if (scopedAgentId) {
    return normalizeAgentId(scopedAgentId);
  }
  return resolvePersistedSessionStoreOwnerForKey(config, normalizedSessionKey).kind === "none"
    ? resolveAmbientOwnerAgentId(config, config.talk?.agentId, {
        surface: "Talk session ownership",
        hint: "Set talk.agentId to the agent that owns unscoped Talk sessions.",
      })
    : resolveSessionAgentId({ config, sessionKey: normalizedSessionKey });
}
