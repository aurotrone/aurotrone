import type { OConfig } from "o/plugin-sdk/config-contracts";
import { inspectDiscordAccount } from "./src/account-inspect.js";

export function inspectDiscordReadOnlyAccount(cfg: OConfig, accountId?: string | null) {
  return inspectDiscordAccount({ cfg, accountId });
}
