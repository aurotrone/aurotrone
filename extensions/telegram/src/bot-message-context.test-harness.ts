import { createHash } from "node:crypto";
import { buildChannelInboundEventContext } from "o/plugin-sdk/channel-inbound";
import { recordInboundSession } from "o/plugin-sdk/conversation-runtime";
import { createLazyRuntimeModule } from "o/plugin-sdk/lazy-runtime";
import { resolveInboundLastRouteSessionKey } from "o/plugin-sdk/routing";
import { resolvePinnedMainDmOwnerFromAllowlist } from "o/plugin-sdk/security-runtime";
import {
  readAmbientTranscriptWatermarkAsync,
  readSessionUpdatedAtAsync,
  resolveAmbientTranscriptWatermarkKey,
  resolveStorePath,
} from "o/plugin-sdk/session-store-runtime";
import type {
  BuildTelegramMessageContextParams,
  TelegramMediaRef,
  TelegramMessageContext,
} from "./bot-message-context.js";
import { setTelegramPluginStateRuntimeForTests } from "./runtime-state.test-support.js";
import { getOptionalTelegramRuntime } from "./runtime.js";

const baseTelegramMessageContextConfig = {
  agents: { defaults: { model: "anthropic/claude-opus-4-5", workspace: "/tmp/o" } },
  channels: { telegram: { dmPolicy: "open", allowFrom: ["*"] } },
  messages: { groupChat: { mentionPatterns: [] } },
} as never;

type TelegramTestSessionRuntime = NonNullable<BuildTelegramMessageContextParams["sessionRuntime"]>;

type BuildTelegramMessageContextForTestParams = {
  message: Record<string, unknown>;
  allMedia?: TelegramMediaRef[];
  replyChain?: BuildTelegramMessageContextParams["replyChain"];
  promptContext?: BuildTelegramMessageContextParams["promptContext"];
  options?: BuildTelegramMessageContextParams["options"];
  cfg?: Record<string, unknown>;
  accountId?: string;
  buildContext?: TelegramTestSessionRuntime["buildChannelInboundEventContext"];
  historyLimit?: number;
  botApi?: Record<string, unknown>;
  sendChatActionHandler?: BuildTelegramMessageContextParams["sendChatActionHandler"];
  sessionRuntime?: null;
  resolveGroupActivation?: BuildTelegramMessageContextParams["resolveGroupActivation"];
  resolveTelegramGroupConfig?: BuildTelegramMessageContextParams["resolveTelegramGroupConfig"];
};

function resolveSessionStorePathForTest(testName: string | undefined): string {
  const hash = createHash("sha256")
    .update(`${process.pid}:${testName ?? "unknown"}`)
    .digest("hex")
    .slice(0, 16);
  return `/tmp/o/session-store-${hash}.json`;
}

function createTelegramMessageContextSessionRuntimeForTest(
  storePath: string,
  buildContext = buildChannelInboundEventContext,
): TelegramTestSessionRuntime {
  return {
    buildChannelInboundEventContext: buildContext,
    readAmbientTranscriptWatermarkAsync: async () => undefined,
    readSessionUpdatedAtAsync: async () => undefined,
    recordInboundSession: async () => undefined,
    resolveAmbientTranscriptWatermarkKey: ({ channel, accountId, conversationId, threadId }) =>
      JSON.stringify([
        channel,
        accountId ?? "",
        conversationId,
        threadId === undefined ? "" : String(threadId),
      ]),
    resolveInboundLastRouteSessionKey: ({ route, sessionKey }) =>
      route.lastRoutePolicy === "main" ? route.mainSessionKey : sessionKey,
    resolvePinnedMainDmOwnerFromAllowlist: () => null,
    resolveStorePath: () => storePath,
  };
}

export async function buildTelegramMessageContextForTest(
  params: BuildTelegramMessageContextForTestParams,
): Promise<TelegramMessageContext | null> {
  const { expect, vi } = await loadVitestModule();
  if (!getOptionalTelegramRuntime()) {
    setTelegramPluginStateRuntimeForTests();
  }
  const buildTelegramMessageContext = await loadBuildTelegramMessageContext();
  const sessionRuntime =
    params.sessionRuntime === null
      ? {
          readAmbientTranscriptWatermarkAsync,
          readSessionUpdatedAtAsync,
          resolveAmbientTranscriptWatermarkKey,
          resolveStorePath,
          recordInboundSession,
          resolveInboundLastRouteSessionKey,
          resolvePinnedMainDmOwnerFromAllowlist,
          buildChannelInboundEventContext: params.buildContext ?? buildChannelInboundEventContext,
        }
      : createTelegramMessageContextSessionRuntimeForTest(
          resolveSessionStorePathForTest(expect.getState().currentTestName),
          params.buildContext,
        );
  return await buildTelegramMessageContext({
    primaryCtx: {
      message: {
        message_id: 1,
        date: 1_700_000_000,
        text: "hello",
        from: { id: 42, first_name: "Alice" },
        ...params.message,
      },
      me: { id: 7, username: "bot" },
    } as never,
    allMedia: params.allMedia ?? [],
    replyChain: params.replyChain ?? [],
    promptContext: params.promptContext ?? [],
    storeAllowFrom: [],
    options: params.options ?? {},
    bot: {
      api: {
        sendChatAction: vi.fn(),
        setMessageReaction: vi.fn(),
        ...params.botApi,
      },
    } as never,
    cfg: (params.cfg ?? baseTelegramMessageContextConfig) as never,
    runtime: {
      recordChannelActivity: () => undefined,
    },
    sessionRuntime,
    account: { accountId: params.accountId ?? "default" } as never,
    historyLimit: params.historyLimit ?? 0,
    dmHistoryLimit: 10,
    dmPolicy: "open",
    allowFrom: ["*"],
    groupAllowFrom: [],
    ackReactionScope: "off",
    logger: { info: vi.fn() },
    resolveGroupActivation: params.resolveGroupActivation ?? (() => undefined),
    resolveGroupRequireMention: () => false,
    resolveTelegramGroupConfig:
      params.resolveTelegramGroupConfig ??
      (() => ({
        groupConfig: { requireMention: false },
        topicConfig: undefined,
      })),
    sendChatActionHandler: params.sendChatActionHandler ?? ({ sendChatAction: vi.fn() } as never),
  });
}

let buildTelegramMessageContextLoader:
  | typeof import("./bot-message-context.js").buildTelegramMessageContext
  | undefined;

async function loadBuildTelegramMessageContext() {
  if (!buildTelegramMessageContextLoader) {
    ({ buildTelegramMessageContext: buildTelegramMessageContextLoader } =
      await import("./bot-message-context.js"));
  }
  return buildTelegramMessageContextLoader;
}

const loadVitestModule = createLazyRuntimeModule(() => import("vitest"));
