import type { WorkboardSessionFacts } from "@aurotrone/workboard-contract";
import { resolveSessionAgentIdStrict } from "o/plugin-sdk/agent-scope-runtime";
import type { OPluginToolContext } from "o/plugin-sdk/plugin-entry";
import { createSessionHistoryVisibilityGuard } from "o/plugin-sdk/session-visibility";

export async function resolveSessionsBoardToolReader(
  context: OPluginToolContext,
): Promise<(row: WorkboardSessionFacts) => Promise<boolean>> {
  const config = context.getRuntimeConfig?.() ?? context.runtimeConfig ?? context.config;
  const requesterSessionKey = context.sessionKey?.trim();
  if (!config || !requesterSessionKey) {
    return async () => false;
  }
  const requesterAgentId = resolveSessionAgentIdStrict({
    config,
    sessionKey: requesterSessionKey,
    agentId: context.agentId,
  });
  const guard = await createSessionHistoryVisibilityGuard({
    config,
    requesterAgentId,
    requesterSessionKey,
    sandboxed: context.sandboxed,
  });
  return async (row) => (await guard.checkRow(row)).allowed;
}
