import type { OConfig } from "o/plugin-sdk/config-contracts";
import { inspectSlackAccount } from "./src/account-inspect.js";

export function inspectSlackReadOnlyAccount(cfg: OConfig, accountId?: string | null) {
  return inspectSlackAccount({ cfg, accountId });
}
