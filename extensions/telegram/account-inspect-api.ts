import type { OConfig } from "./runtime-api.js";
import { inspectTelegramAccount } from "./src/account-inspect.js";

export function inspectTelegramReadOnlyAccount(cfg: OConfig, accountId?: string | null) {
  return inspectTelegramAccount({ cfg, accountId });
}
