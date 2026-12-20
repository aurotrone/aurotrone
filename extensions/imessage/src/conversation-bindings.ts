import type { OConfig } from "o/plugin-sdk/config-contracts";
import {
  createAccountScopedConversationBindingManager,
  createAccountScopedConversationBindingManagerV2,
  type AccountScopedConversationBindingManager,
  type AccountScopedConversationBindingManagerV2,
  type BindingTargetKind,
} from "o/plugin-sdk/thread-bindings-runtime";
import { warnPluginSdkDeprecation } from "o/plugin-sdk/thread-bindings-session-runtime";

type IMessageBindingTargetKind = "subagent" | "acp";

const IMESSAGE_CONVERSATION_BINDINGS_STATE_KEY = Symbol.for(
  "o.imessageConversationBindingsState",
);

function toSessionBindingTargetKind(raw: IMessageBindingTargetKind): BindingTargetKind {
  return raw === "subagent" ? "subagent" : "session";
}

function toIMessageTargetKind(raw: BindingTargetKind): IMessageBindingTargetKind {
  return raw === "subagent" ? "subagent" : "acp";
}

/** @deprecated Use createIMessageConversationBindingManagerV2; final compatibility day: 2026-12-31. Removal in the first January 2027 stable release. */
export function createIMessageConversationBindingManager(params: {
  accountId?: string;
  cfg: OConfig;
}): AccountScopedConversationBindingManager<IMessageBindingTargetKind> {
  warnPluginSdkDeprecation({
    family: "conversation-bindings",
    method: "createIMessageConversationBindingManager",
    replacement: "createIMessageConversationBindingManagerV2",
  });
  return createAccountScopedConversationBindingManager({
    channel: "imessage",
    cfg: params.cfg,
    accountId: params.accountId,
    stateKey: IMESSAGE_CONVERSATION_BINDINGS_STATE_KEY,
    toStoredTargetKind: toIMessageTargetKind,
    toSessionBindingTargetKind,
  });
}

export function createIMessageConversationBindingManagerV2(params: {
  accountId?: string;
  cfg: OConfig;
}): AccountScopedConversationBindingManagerV2<IMessageBindingTargetKind> {
  return createAccountScopedConversationBindingManagerV2({
    channel: "imessage",
    cfg: params.cfg,
    accountId: params.accountId,
    stateKey: IMESSAGE_CONVERSATION_BINDINGS_STATE_KEY,
    toStoredTargetKind: toIMessageTargetKind,
    toSessionBindingTargetKind,
  });
}
