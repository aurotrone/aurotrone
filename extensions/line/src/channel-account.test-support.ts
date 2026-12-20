import type { OConfig } from "o/plugin-sdk/config-contracts";
import type { LineConfig, ResolvedLineAccount } from "./types.js";

export function lineConfig(line: LineConfig): OConfig {
  return { channels: { line } };
}

export function lineAccount(config: ResolvedLineAccount["config"] = {}): ResolvedLineAccount {
  return {
    accountId: "default",
    enabled: true,
    channelAccessToken: "token",
    channelSecret: "secret",
    tokenSource: "config",
    signingSecretSource: "config",
    tokenStatus: "available",
    signingSecretStatus: "available",
    config,
  };
}
