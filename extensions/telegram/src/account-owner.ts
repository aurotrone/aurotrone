import type { OConfig } from "o/plugin-sdk/config-contracts";
import { resolveAgentRoute } from "o/plugin-sdk/routing";

export function resolveTelegramAccountOwnerAgentId(params: {
  cfg: OConfig;
  accountId?: string | null;
}): string {
  const { cfg, accountId } = params;
  return resolveAgentRoute({ cfg, channel: "telegram", accountId }).agentId;
}
