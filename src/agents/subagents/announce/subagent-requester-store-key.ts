import { resolveAgentMainSessionKey } from "../../../config/sessions/main-session.js";
import type { OConfig } from "../../../config/types.o.js";
import { normalizeMainKey } from "../../../routing/session-key.js";
import { resolveSessionAgentId } from "../../agent-scope.js";

export function resolveRequesterStoreKey(
  cfg: OConfig,
  requesterSessionKey: string,
  explicitAgentId?: string,
): string {
  const raw = (requesterSessionKey ?? "").trim();
  if (!raw || raw === "global" || raw === "unknown" || raw.startsWith("agent:")) {
    return raw;
  }
  const agentId = resolveSessionAgentId({
    sessionKey: raw,
    config: cfg,
    agentId: explicitAgentId,
  });
  const mainKey = normalizeMainKey(cfg.session?.mainKey);
  if (raw === "main" || raw === mainKey) {
    return cfg.session?.scope === "global"
      ? "global"
      : resolveAgentMainSessionKey({ cfg, agentId });
  }
  return `agent:${agentId}:${raw}`;
}
