import { normalizeAccountId } from "o/plugin-sdk/account-id";
import type { OConfig } from "o/plugin-sdk/config-contracts";
import { PlatformMessageNotDispatchedError } from "o/plugin-sdk/error-runtime";
import { resolveTelegramAccount, resolveTelegramAccountConfig } from "./accounts.js";

export function prepareTelegramFinalDeliveryConfig(
  cfg: OConfig,
  accountId: string,
  admittedToken: string,
): OConfig {
  const token = admittedToken.trim();
  const account = resolveTelegramAccount({ cfg, accountId });
  if (
    !token ||
    !account.enabled ||
    account.accountId !== normalizeAccountId(accountId) ||
    account.token.trim() !== token
  ) {
    const message = "The Telegram reply sender changed during this turn; delivery was not started.";
    throw new PlatformMessageNotDispatchedError(message, {
      cause: new Error(message),
      retryable: false,
    });
  }
  const telegram = cfg.channels?.telegram;
  const accounts = telegram?.accounts;
  const key =
    accounts && Object.hasOwn(accounts, account.accountId)
      ? account.accountId
      : (Object.keys(accounts ?? {}).find(
          (candidateKey) => normalizeAccountId(candidateKey) === account.accountId,
        ) ?? account.accountId);
  return {
    ...cfg,
    channels: {
      ...cfg.channels,
      telegram: {
        ...telegram,
        accounts: {
          ...accounts,
          [key]: {
            ...resolveTelegramAccountConfig(cfg, account.accountId),
            tokenFile: undefined,
            botToken: token,
          },
        },
      },
    },
  };
}
