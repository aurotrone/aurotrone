import type { OConfig } from "../../config/types.o.js";
import { LEGACY_IMPLICIT_AGENT_ID } from "../../routing/session-key.js";
import { listAgentIds } from "../agent-scope-config.js";
import { resolveSharedMainAuthAgentDir } from "./shared-main-dir.js";

export function resolveSharedMainAuthLoginTarget(
  config: OConfig,
  requestedAgentId: unknown,
): { agentId: string; agentDir: string } | undefined {
  if (
    typeof requestedAgentId !== "string" ||
    requestedAgentId.trim().toLowerCase() !== LEGACY_IMPLICIT_AGENT_ID ||
    config.agents?.defaults?.authInheritance?.agentId?.trim() !== LEGACY_IMPLICIT_AGENT_ID ||
    listAgentIds(config).includes(LEGACY_IMPLICIT_AGENT_ID)
  ) {
    return undefined;
  }
  return { agentId: LEGACY_IMPLICIT_AGENT_ID, agentDir: resolveSharedMainAuthAgentDir() };
}
