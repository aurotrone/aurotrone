import type { SQLInputValue } from "node:sqlite";
import { expect } from "vitest";
import { withEngineStoreAdmission as admit } from "../infra/database-engine/admission-scope.js";
import { openNodeSqliteDatabase } from "../infra/node-sqlite.js";

export function createDatabaseOpener(owners: Awaited<ReturnType<typeof loadOwners>>) {
  return (options: { agentId: string; path?: string }) => {
    const database = admit(() => owners.openOAgentDatabase(options));
    const statement = (sql: string) => database.db.prepare(sql);
    return {
      ...database,
      get: (sql: string, ...values: SQLInputValue[]) => admit(() => statement(sql).get(...values)),
      write: (sql: string, ...values: SQLInputValue[]) =>
        admit(() =>
          owners.runOAgentWriteTransaction(
            ({ db }) => db.prepare(sql).run(...values),
            options,
          ),
        ),
      [Symbol.dispose]: () => admit(() => owners.closeOAgentDatabaseByPath(database.path)),
    };
  };
}

export function expectAnchorOnly(databasePath: string) {
  using db = openNodeSqliteDatabase(databasePath, { readOnly: true });
  expect(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()).toEqual([
    { name: "o_engine_anchor" },
  ]);
}

export async function loadOwners() {
  const [
    database,
    readonly,
    sessions,
    transcripts,
    hydration,
    outbox,
    drain,
    cleanup,
    search,
    nativeSearch,
    engine,
    transcriptStore,
    transcriptFts,
  ] = await Promise.all([
    import("./o-agent-db.js"),
    import("./o-agent-db-readonly.js"),
    import("../config/sessions/session-accessor.sqlite-entry.js"),
    import("../config/sessions/session-accessor.sqlite-transcript-write.js"),
    import("../config/sessions/session-transcript-hydration.js"),
    import("../agents/harness/context-engine-turn-outbox-store.js"),
    import("../agents/harness/context-engine-turn-outbox.js"),
    import("../test-utils/session-state-cleanup.js"),
    import("../config/sessions/session-transcript-search.js"),
    import("../config/sessions/session-transcript-search.worker.js"),
    import("./o-agent-db-engine.js"),
    import("../config/sessions/session-accessor.sqlite-transcript-store.js"),
    import("../config/sessions/session-transcript-fts.js"),
  ]);
  return {
    openOAgentDatabase: database.openOAgentDatabase,
    getOAgentDatabaseIfOpen: database.getOAgentDatabaseIfOpen,
    closeOAgentDatabaseByPath: database.closeOAgentDatabaseByPath,
    closeOAgentDatabaseByPathAsync: database.closeOAgentDatabaseByPathAsync,
    runOAgentWriteTransaction: database.runOAgentWriteTransaction,
    openOAgentDatabaseReadOnly: readonly.openOAgentDatabaseReadOnly,
    upsertSessionEntryCore: sessions.upsertSessionEntryCore,
    appendTranscriptMessage: transcripts.appendTranscriptMessage,
    prepareSessionTranscriptHydration: hydration.prepareSessionTranscriptHydration,
    openContextEngineTurnOutboxWorkerStore: outbox.openContextEngineTurnOutboxWorkerStore,
    drainContextEngineTurnOutbox: drain.drainContextEngineTurnOutbox,
    cleanupSessionStateForTest: cleanup.cleanupSessionStateForTest,
    searchSessionTranscripts: search.searchSessionTranscripts,
    searchSessionTranscriptsReadOnlySync: nativeSearch.searchSessionTranscriptsReadOnlySync,
    admitAgentEngineSearchExtensions: engine.admitAgentEngineSearchExtensions,
    openAgentEngineStore: engine.openAgentEngineStore,
    appendTranscriptEventsInTransaction: transcriptStore.appendTranscriptEventsInTransaction,
    createSessionTranscriptFtsInserter: transcriptFts.createSessionTranscriptFtsInserter,
    selectSessionTranscriptFtsRows: transcriptFts.selectSessionTranscriptFtsRows,
  };
}
