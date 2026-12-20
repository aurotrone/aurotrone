import fs from "node:fs/promises";
import type { AgentMessage } from "o/plugin-sdk/agent-harness-runtime";
import type { SessionEntry } from "o/plugin-sdk/agent-sessions";
import {
  readCodexSessionContext,
  SessionTranscriptReadFenceError,
  type SessionTranscriptContextVersion,
  type SessionTranscriptContextProjectionSource,
} from "o/plugin-sdk/codex-session-transcript-runtime";
import { createLazyRuntimeModule } from "o/plugin-sdk/lazy-runtime";
import type {
  SessionTranscriptTargetParams,
  TranscriptTurnAdmission,
} from "o/plugin-sdk/session-transcript-runtime";
import { isRecord } from "o/plugin-sdk/string-coerce-runtime";
import {
  CodexHistoryRejection,
  codexHistoryRejectionReason,
  type CodexHistoryReadResult,
} from "./history-rejection.js";
import { sanitizeCodexHistoryImagePayloads } from "./image-payload-sanitizer.js";

const loadAgentSessions = createLazyRuntimeModule(async () => {
  const { buildSessionContext, migrateSessionEntries, parseSessionEntries } =
    await import("o/plugin-sdk/agent-sessions");
  return { buildSessionContext, migrateSessionEntries, parseSessionEntries };
});

export type ResolvedCodexHistoryTarget =
  | { kind: "empty" }
  | { kind: "file"; sessionFile: string }
  | {
      kind: "sqlite";
      target: Required<
        Pick<SessionTranscriptTargetParams, "agentId" | "sessionId" | "sessionKey" | "storePath">
      >;
    };

export function consumeCodexHistory<T>(
  messages: Iterable<AgentMessage>,
  header: unknown,
  sessionId: string,
  read: (messages: Iterable<AgentMessage>) => T,
  imageLabel = "codex mirrored history",
): T {
  if (!isRecord(header) || header.type !== "session") {
    return read([]);
  }
  if (typeof header.id !== "string") {
    throw new CodexHistoryRejection("malformed_header");
  }
  if (header.id !== sessionId) {
    return read([]);
  }
  return read(
    (function* () {
      for (const message of messages) {
        yield sanitizeCodexHistoryImagePayloads(message, imageLabel);
      }
    })(),
  );
}

export async function readCodexNativeHistory<T>(
  target: ResolvedCodexHistoryTarget,
  sessionId: string,
  read: (messages: Iterable<AgentMessage>) => T,
  admission?: TranscriptTurnAdmission,
  onSnapshot?: (version: SessionTranscriptContextVersion | undefined) => void,
  physicalSource?: SessionTranscriptContextProjectionSource["physicalSource"],
): Promise<CodexHistoryReadResult<T>> {
  const consume = (
    messages: Iterable<AgentMessage>,
    header: unknown,
    version?: SessionTranscriptContextVersion,
  ): CodexHistoryReadResult<T> => {
    try {
      onSnapshot?.(version);
      return { status: "ok", value: consumeCodexHistory(messages, header, sessionId, read) };
    } catch (error) {
      return { status: "rejected", reason: codexHistoryRejectionReason(error) };
    }
  };
  try {
    if (target.kind === "empty") {
      return consume([], undefined);
    }
    if (target.kind === "sqlite") {
      return readCodexSessionContext(target.target, consume, admission, physicalSource);
    }
    const { buildSessionContext, migrateSessionEntries, parseSessionEntries } =
      await loadAgentSessions();
    const entries = parseSessionEntries(await fs.readFile(target.sessionFile, "utf-8"));
    return consume(
      (function* () {
        migrateSessionEntries(entries);
        const sessionEntries = entries.filter(
          (entry): entry is SessionEntry => isRecord(entry) && entry.type !== "session",
        );
        yield* buildSessionContext(sessionEntries).messages;
      })(),
      entries[0],
    );
  } catch (error) {
    if (isRecord(error) && error.code === "ENOENT") {
      return consume([], undefined);
    }
    const accessRejected =
      error instanceof SessionTranscriptReadFenceError ||
      (isRecord(error) && (error.code === "EACCES" || error.code === "EPERM"));
    return {
      status: "rejected",
      reason: accessRejected ? "access_rejected" : codexHistoryRejectionReason(error),
    };
  }
}
