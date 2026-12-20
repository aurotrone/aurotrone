import { resolveListedDefaultAccountId } from "o/plugin-sdk/account-core";
import { DEFAULT_ACCOUNT_ID, normalizeOptionalAccountId } from "o/plugin-sdk/account-id";
import { listAgentIds } from "o/plugin-sdk/agent-scope-runtime";
import type { OConfig } from "o/plugin-sdk/config-contracts";
import { resolveDefaultAgentBoundAccountId } from "o/plugin-sdk/routing";
import { listTelegramAccountIds } from "./account-config.js";

export function resolveDefaultTelegramAccountSelection(cfg: OConfig): {
  accountId: string;
  shouldWarnMissingDefault: boolean;
} {
  const boundDefault =
    cfg.agents?.ownership === "explicit" && listAgentIds(cfg).length !== 1
      ? null
      : resolveDefaultAgentBoundAccountId(cfg, "telegram");
  if (boundDefault) {
    return {
      accountId: boundDefault,
      shouldWarnMissingDefault: false,
    };
  }
  const accountIds = listTelegramAccountIds(cfg);
  const configuredDefaultAccountId =
    normalizeOptionalAccountId(cfg.channels?.telegram?.defaultAccount) ?? undefined;
  const hasExplicitDefaultAccount = configuredDefaultAccountId
    ? accountIds.includes(configuredDefaultAccountId)
    : false;
  const resolved = resolveListedDefaultAccountId({
    accountIds,
    configuredDefaultAccountId,
  });
  return {
    accountId: resolved,
    shouldWarnMissingDefault:
      resolved === accountIds[0] &&
      !hasExplicitDefaultAccount &&
      !accountIds.includes(DEFAULT_ACCOUNT_ID) &&
      accountIds.length > 1,
  };
}

export function resolveDefaultTelegramAccountId(cfg: OConfig): string {
  return resolveDefaultTelegramAccountSelection(cfg).accountId;
}
