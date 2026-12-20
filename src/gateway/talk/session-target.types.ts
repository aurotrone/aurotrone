import type { OConfig } from "../../config/types.o.js";

export type PreparedTalkSessionTarget = Readonly<{
  agentId: string;
  sessionKey: string;
  canonicalKey: string;
  storePath: string;
  assertCurrent(cfg: OConfig): void;
}>;
