import type { OConfig } from "o/plugin-sdk/config-contracts";
import {
  resolveReactionLevel,
  type ReactionLevel,
  type ResolvedReactionLevel as BaseResolvedReactionLevel,
} from "o/plugin-sdk/status-helpers";
import { inspectTelegramAccount } from "./account-inspect.js";

export type TelegramReactionLevel = ReactionLevel;
export type ResolvedReactionLevel = BaseResolvedReactionLevel;

export function resolveTelegramReactionLevel(params: {
  cfg: OConfig;
  accountId?: string;
}): ResolvedReactionLevel {
  return resolveReactionLevel({
    value: inspectTelegramAccount(params).config.reactionLevel,
    defaultLevel: "minimal",
    invalidFallback: "ack",
  });
}
