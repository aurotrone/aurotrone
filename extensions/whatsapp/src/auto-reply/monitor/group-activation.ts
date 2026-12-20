import type { OConfig } from "o/plugin-sdk/config-contracts";
import { normalizeGroupActivation } from "o/plugin-sdk/group-activation";
import { getSessionEntryAsync, resolveStorePath } from "o/plugin-sdk/session-store-runtime";
import { resolveWhatsAppInboundPolicy } from "../../inbound-policy.js";

export async function resolveGroupActivationFor(params: {
  cfg: OConfig;
  accountId?: string | null;
  agentId: string;
  sessionKey: string;
  conversationId: string;
}) {
  const storePath = resolveStorePath(params.cfg.session?.store, {
    agentId: params.agentId,
  });
  const entry = await getSessionEntryAsync({
    storePath,
    agentId: params.agentId,
    sessionKey: params.sessionKey,
  });
  const requireMention = resolveWhatsAppInboundPolicy({
    cfg: params.cfg,
    accountId: params.accountId,
  }).resolveConversationRequireMention(params.conversationId);
  const defaultActivation = !requireMention ? "always" : "mention";
  return normalizeGroupActivation(entry?.groupActivation) ?? defaultActivation;
}
