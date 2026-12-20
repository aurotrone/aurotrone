import type { OConfig } from "../../config/types.o.js";
import { normalizeAccountId } from "../../routing/session-key.js";

const MB = 1024 * 1024;

export function resolveChannelMediaMaxBytes(params: {
  cfg: OConfig;
  resolveChannelLimitMb: (params: { cfg: OConfig; accountId: string }) => number | undefined;
  accountId?: string | null;
}): number | undefined {
  const accountId = normalizeAccountId(params.accountId);
  const channelLimit = params.resolveChannelLimitMb({
    cfg: params.cfg,
    accountId,
  });
  const limitMb = channelLimit || params.cfg.agents?.defaults?.mediaMaxMb;
  return limitMb ? Math.floor(limitMb * MB) : undefined;
}
