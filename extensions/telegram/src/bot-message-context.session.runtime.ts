import { recordInboundSession } from "o/plugin-sdk/conversation-runtime";
import { resolveInboundLastRouteSessionKey } from "o/plugin-sdk/routing";
import { resolvePinnedMainDmOwnerFromAllowlist } from "o/plugin-sdk/security-runtime";
import {
  readAmbientTranscriptWatermarkAsync,
  readSessionUpdatedAtAsync,
  resolveAmbientTranscriptWatermarkKey,
  resolveStorePath,
} from "o/plugin-sdk/session-store-runtime";

export const telegramSessionStoreRuntime = {
  readAmbientTranscriptWatermarkAsync,
  readSessionUpdatedAtAsync,
  resolveAmbientTranscriptWatermarkKey,
  resolveStorePath,
  recordInboundSession,
  resolveInboundLastRouteSessionKey,
  resolvePinnedMainDmOwnerFromAllowlist,
};
