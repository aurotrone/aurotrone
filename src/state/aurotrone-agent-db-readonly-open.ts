import fs from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { isMainThread } from "node:worker_threads";
import { normalizeAgentId } from "@aurotrone/normalization-core/agent-id";
import { isDeletedAgentDatabasePath } from "../infra/agent-database-readers.js";
import { assertEngineStoreExecutionAllowed } from "../infra/database-engine/admission-scope.js";
import { observeConnection } from "../infra/database-engine/observation.js";
import { enableNodeSqliteKyselyStatementCache } from "../infra/kysely-sync-cache-state.js";
import { openNodeSqliteDatabase, resolveExistingSqliteFileUri } from "../infra/node-sqlite.js";
import type { EngineConnection } from "../infra/sql-connection.js";
import { sqlitePrimaryResultCode } from "../infra/sqlite-error-diagnostics.js";
import {
  admitSqliteSchema,
  getAdmittedSqliteSchemaFacts,
  runSqliteReadOperationSync,
} from "../infra/sqlite-schema-facts.js";
import { SqliteSchemaMismatchError } from "../infra/sqlite-schema-issues.js";
import { openSqliteReadOnlyDatabase } from "../infra/sqlite-snapshot-source.js";
import { runSqliteReadSnapshotSync } from "../infra/sqlite-transaction.js";
import { applySqlitePerformancePragmas } from "../infra/sqlite-wal.js";
import { resolveAgentCreationClaimAgentId } from "./agent-creation-claim.js";
import { prepareAgentDeletionJournalStatus } from "./agent-deletion-journal-status.js";
import { isArtifactPreservingStateRead } from "./artifact-preserving-state-reads.js";
import { loadOAgentCanonicalValidationReceipt } from "./o-agent-canonical-validation-receipt.js";
import { assertCanonicalSessionValidationSchema } from "./o-agent-canonical-validation-schema.js";
import { hasPendingAgentStartupColumns } from "./o-agent-db-additive-columns.js";
import type { OAgentDatabaseOptions } from "./o-agent-db-contract.js";
import { agentEngineInput, openAgentEngineStore } from "./o-agent-db-engine.js";
import { registerOAgentDatabaseIdentity } from "./o-agent-db-identity.js";
import {
  classifyOAgentDatabaseReadError,
  recordOAgentDatabaseReadOpenFailure,
} from "./o-agent-db-read-error.js";
import { registerOAgentDatabaseSyncResource } from "./o-agent-db-resources.js";
import {
  assertCanonicalAgentPersistenceVersion,
  assertExistingAgentSchemaOwner,
  assertSupportedAgentSchemaVersion,
  readExistingAgentSchemaMeta,
} from "./o-agent-db-schema-read.js";
import { revalidateAgentDatabaseTerminalOpen } from "./o-agent-db-terminal.js";
import {
  adoptOAgentDatabaseSchema,
  hasOAgentCanonicalValidation,
} from "./o-agent-db-validation-cache.js";
import {
  isIncognitoOAgentSqlitePath,
  resolveOAgentSqlitePath,
} from "./o-agent-db.paths.js";
import { readODatabaseQuarantineFailure } from "./o-quarantine-store.js";
import { AUROTRONE_SQLITE_BUSY_TIMEOUT_MS } from "./o-state-db-contract.js";
import { resolveOStateSqlitePath } from "./o-state-db.paths.js";

export type OAgentReadOnlyDatabase = {
  agentId: string;
  db: EngineConnection;
  path: string;
};

export type OAgentReadOnlyDatabaseHandle = OAgentReadOnlyDatabase & {
  close: () => void;
};

export type OAgentDatabaseReadOnlyOpenResult =
  | { found: true; database: OAgentReadOnlyDatabaseHandle }
  | { found: false; reason: "database-missing" | "schema-missing" };

export type OAgentDatabaseReadOnlyResult<T> =
  | { found: true; value: T }
  | { found: false; reason: "database-missing" | "schema-missing" };

export function readOAgentDatabase<T>(
  database: OAgentReadOnlyDatabase,
  operation: (database: OAgentReadOnlyDatabase) => T,
): { found: true; value: T } | { found: false; reason: "schema-missing" } {
  try {
    return runSqliteReadOperationSync(database.db, () => {
      return hasAdmittedAgentReadOnlySchema(database)
        ? ({ found: true, value: operation(database) } as const)
        : ({ found: false, reason: "schema-missing" } as const);
    });
  } catch (error) {
    throw sqlitePrimaryResultCode(error) === 1
      ? classifyOAgentDatabaseReadError(database.db, error)
      : error;
  }
}

function hasAdmittedAgentReadOnlySchema(database: OAgentReadOnlyDatabase): boolean {
  const userVersion = assertSupportedAgentSchemaVersion(database.db, database.path);
  const schemaMeta = readExistingAgentSchemaMeta(database.db);
  assertCanonicalAgentPersistenceVersion(database.db, database.path, userVersion);
  if (!schemaMeta) {
    return false;
  }
  assertExistingAgentSchemaOwner(schemaMeta, database.agentId, database.path);
  assertCanonicalSessionValidationSchema(database.db);
  return true;
}

export function hasOAgentReadOnlySchema(
  database: OAgentReadOnlyDatabase,
  onAdmitted?: () => void,
): boolean {
  return runSqliteReadOperationSync(database.db, () => {
    if (!hasAdmittedAgentReadOnlySchema(database)) {
      return false;
    }
    onAdmitted?.();
    return true;
  });
}

export function readOAgentDatabaseSnapshot<T>(
  database: OAgentReadOnlyDatabase,
  operation: (database: OAgentReadOnlyDatabase) => T,
): OAgentDatabaseReadOnlyResult<T> {
  let result!: OAgentDatabaseReadOnlyResult<T>;
  runSqliteReadSnapshotSync(database.db, () => {
    result = readOAgentDatabase(database, operation);
    return result.found ? result.value : undefined;
  });
  return result;
}

export function withFreshOAgentDatabaseReadOnly<T>(
  operation: (database: OAgentReadOnlyDatabase) => T,
  options: OAgentDatabaseOptions,
  behavior: { allowExtension?: boolean; snapshot?: boolean } = {},
): OAgentDatabaseReadOnlyResult<T> {
  const opened = openOAgentDatabaseReadOnly(options, behavior);
  if (!opened.found) {
    return opened;
  }
  try {
    return behavior.snapshot
      ? readOAgentDatabaseSnapshot(opened.database, operation)
      : readOAgentDatabase(opened.database, operation);
  } finally {
    opened.database.close();
  }
}

export function openOAgentDatabaseReadOnly(
  options: OAgentDatabaseOptions,
  behavior: { allowExtension?: boolean; lifecycle?: "agent" } = {},
): OAgentDatabaseReadOnlyOpenResult {
  const engineInput = agentEngineInput();
  if (engineInput) {
    assertEngineStoreExecutionAllowed();
  }
  const agentId = normalizeAgentId(options.agentId);
  const pathname = resolveOAgentSqlitePath({ ...options, agentId });
  if (isIncognitoOAgentSqlitePath(pathname, { agentId, env: options.env })) {
    return { found: false, reason: "database-missing" };
  }
  if (isDeletedAgentDatabasePath(pathname)) {
    const statePath = resolveOStateSqlitePath(options.env ?? process.env);
    const creationAgentId = resolveAgentCreationClaimAgentId(agentId, statePath);
    if (
      !creationAgentId ||
      !isDeletedAgentDatabasePath(pathname, creationAgentId) ||
      prepareAgentDeletionJournalStatus(statePath, agentId)() !== "complete"
    ) {
      return { found: false, reason: "database-missing" };
    }
  }
  if (!fs.existsSync(pathname)) {
    return { found: false, reason: "database-missing" };
  }
  revalidateAgentDatabaseTerminalOpen(pathname);
  const persistedQuarantine = readODatabaseQuarantineFailure("agent", pathname, {
    env: options.env,
  });
  if (persistedQuarantine) {
    recordOAgentDatabaseReadOpenFailure(persistedQuarantine);
    throw persistedQuarantine;
  }
  let db: DatabaseSync;
  try {
    db = engineInput
      ? openNodeSqliteDatabase(resolveExistingSqliteFileUri(pathname), {
          timeout: AUROTRONE_SQLITE_BUSY_TIMEOUT_MS,
        })
      : openSqliteReadOnlyDatabase(pathname, {
          timeout: AUROTRONE_SQLITE_BUSY_TIMEOUT_MS,
          ...(behavior.allowExtension ? { allowExtension: true } : {}),
        });
  } catch (error) {
    recordOAgentDatabaseReadOpenFailure(error);
    throw error;
  }
  let closed = false;
  let selected: EngineConnection = db;
  let unregister: (() => void) | undefined;
  const close = () => {
    if (closed) {
      return;
    }
    if (selected !== db && selected.isOpen) {
      selected.close();
    }
    if (db.isOpen) {
      db.close();
    }
    closed = true;
    unregister?.();
    unregister = undefined;
  };
  try {
    let database: OAgentReadOnlyDatabaseHandle;
    if (engineInput) {
      selected = openAgentEngineStore(
        db,
        agentId,
        pathname,
        true,
        (connection, error) => {
          selected = connection;
          throw error;
        },
        true,
      );
      registerOAgentDatabaseIdentity(selected);
      database = { agentId, db: selected, path: pathname, close };
    } else {
      observeConnection(db);
      enableNodeSqliteKyselyStatementCache(db);
      applySqlitePerformancePragmas(db, { databasePath: pathname });
      registerOAgentDatabaseIdentity(db);
      const privatePath = isArtifactPreservingStateRead("agent", pathname)
        ? db.location()
        : undefined;
      database = { agentId, db, path: privatePath ?? pathname, close };
      const hasSchema =
        adoptOAgentDatabaseSchema(database) ||
        runSqliteReadOperationSync(db, () => {
          admitSqliteSchema(db);
          if (!hasAdmittedAgentReadOnlySchema(database)) {
            return false;
          }
          const schema = getAdmittedSqliteSchemaFacts(database.db);
          if (schema && hasPendingAgentStartupColumns(schema.tableSql)) {
            throw new SqliteSchemaMismatchError(
              `Aurotrone agent database ${database.path} requires writable startup admission before session reads; restart the Gateway or run aurotrone doctor --fix.`,
            );
          }
          return true;
        });
      if (!hasSchema) {
        close();
        return { found: false, reason: "schema-missing" };
      }
      if (!isMainThread) {
        loadOAgentCanonicalValidationReceipt(database);
        hasOAgentCanonicalValidation(database);
      }
    }
    if (behavior.lifecycle === "agent") {
      unregister = registerOAgentDatabaseSyncResource({
        agentId,
        path: pathname,
        revoke: close,
        close,
      });
    }
    return { found: true, database };
  } catch (error) {
    close();
    recordOAgentDatabaseReadOpenFailure(error);
    throw error;
  }
}
