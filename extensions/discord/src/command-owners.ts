import { resolveCommandOwnerEntries } from "o/plugin-sdk/channel-config-helpers";
import type { OConfig } from "o/plugin-sdk/config-contracts";
import { resolveDefaultDiscordAccountId } from "./accounts.js";

export function resolveDiscordCommandOwnerEntries(
  cfg: OConfig,
  accountId?: string | null,
): string[] | undefined {
  const entries = resolveCommandOwnerEntries({
    cfg,
    channelId: "discord",
    accountId: accountId ?? resolveDefaultDiscordAccountId(cfg),
  })
    .map((entry) => entry.trim())
    .filter((entry) => entry && (/^(discord|user|pk):/i.test(entry) || !entry.includes(":")));
  return entries.length > 0 ? entries : undefined;
}

export function resolveDiscordCommandOwnerAllowFrom(
  cfg: OConfig,
  accountId?: string | null,
): string[] | undefined {
  return resolveDiscordCommandOwnerEntries(cfg, accountId)
    ?.map((entry) => entry.replace(/^discord:/i, "").trim())
    .filter(Boolean);
}
