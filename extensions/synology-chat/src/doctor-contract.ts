import type { OConfig } from "o/plugin-sdk/config-contracts";
import { asOptionalObjectRecord } from "o/plugin-sdk/string-coerce-runtime";

export function normalizeCompatibilityConfig({ cfg }: { cfg: OConfig }) {
  const config = structuredClone(cfg);
  const path = "channels.synology-chat";
  const channel = asOptionalObjectRecord(config.channels?.["synology-chat"]);
  const changes: string[] = [];
  if (channel?.dmPolicy === "pairing") {
    channel.dmPolicy = "allowlist";
    changes.push(
      `${path}.dmPolicy: changed pairing to allowlist; configure allowedUserIds to admit senders.`,
    );
  }
  for (const [id, value] of Object.entries(asOptionalObjectRecord(channel?.accounts) ?? {})) {
    const account = asOptionalObjectRecord(value);
    if (account?.dmPolicy === "pairing") {
      account.dmPolicy = "allowlist";
      changes.push(
        `${path}.accounts.${id}.dmPolicy: changed pairing to allowlist; configure allowedUserIds to admit senders.`,
      );
    }
  }
  return { config: changes.length > 0 ? config : cfg, changes };
}
