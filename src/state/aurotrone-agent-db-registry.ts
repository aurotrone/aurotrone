import { statSync } from "node:fs";
import path from "node:path";
import { executeSqliteQuerySync, getNodeSqliteKysely } from "../infra/kysely-sync.js";
import { resolveIdentityPathViaExistingAncestorSync } from "../infra/path-existence.js";
import type { EngineConnection } from "../infra/sql-connection.js";
import { stageSqliteTransactionState } from "../infra/sqlite-post-commit.js";
import {
  assertAgentDeletionPathFence,
  prepareAgentDeletionPathFence,
} from "./agent-deletion-journal.js";
import {
  AUROTRONE_AGENT_SCHEMA_VERSION,
  type OAgentDatabaseRegistrationObserver,
} from "./o-agent-db-contract.js";
import {
  emitOAgentDatabaseRegistryChange,
  recordOAgentDatabaseRegistryMutation,
} from "./o-agent-db-registry-listing.js";
import {
  adoptOAgentDatabaseSchema,
  invalidateOAgentDatabaseValidation,
  invalidateOAgentDatabaseValidationsForAgent,
  setOAgentDatabaseValidation,
} from "./o-agent-db-validation-cache.js";
import {
  isPersistentOAgentDatabasePath,
  isSameOAgentDatabasePath,
} from "./o-agent-db.paths.js";
import { requireOStateDatabaseIdentity } from "./o-state-db-cache.js";
import type { OStateDatabase } from "./o-state-db-contract.js";
import type { DB as OStateKyselyDatabase } from "./o-state-db.generated.js";
import { runOStateWriteTransaction } from "./o-state-db.js";
import {
  resolveOAgentDatabaseStoredPath,
  resolveORegisteredAgentDatabasePath,
} from "./o-state-db.paths.js";

export {
  inspectORegisteredAgentDatabases,
  listORegisteredAgentDatabases,
  readOAgentDatabaseRegistryToken,
} from "./o-agent-db-registry-listing.js";

type OAgentRegistryDatabase = Pick<OStateKyselyDatabase, "agent_databases">;

function resolveRegisteredAgentDatabaseStoredPath(
  database: OStateDatabase,
  params: { agentId: string; path: string },
): string {
  const storedPath = resolveOAgentDatabaseStoredPath(database.path, params.path);
  if (params.path !== resolveIdentityPathViaExistingAncestorSync(params.path)) {
    return storedPath;
  }
  const db = getNodeSqliteKysely<OAgentRegistryDatabase>(database.db);
  const { rows } = executeSqliteQuerySync(
    database.db,
    db.selectFrom("agent_databases").select("path").where("agent_id", "=", params.agentId),
  );
  return rows.some((row) => row.path === storedPath)
    ? storedPath
    : (rows.find((row) =>
        isSameOAgentDatabasePath(
          resolveORegisteredAgentDatabasePath(database.path, row.path),
          params.path,
        ),
      )?.path ?? storedPath);
}

export function registerOAgentDatabase(
  params: {
    agentId: string;
    path: string;
    env?: NodeJS.ProcessEnv;
    schemaVersion?: number;
    admittedDb?: EngineConnection;
  },
  observer?: OAgentDatabaseRegistrationObserver,
): void {
  if (!isPersistentOAgentDatabasePath(params.path, params.env)) {
    if (params.admittedDb) {
      setOAgentDatabaseValidation({ ...params, db: params.admittedDb });
    }
    return;
  }
  const deletionFence = prepareAgentDeletionPathFence(
    { agentId: params.agentId, path: params.path },
    { env: params.env },
  );
  let sizeBytes: number | null = null;
  try {
    sizeBytes = statSync(params.path).size;
  } catch {
    sizeBytes = null;
  }
  const lastSeenAt = Date.now();
  observer?.starting?.();
  runOStateWriteTransaction(
    (database) => {
      assertAgentDeletionPathFence(database, deletionFence);
      const storedPath = resolveRegisteredAgentDatabaseStoredPath(database, params);
      const db = getNodeSqliteKysely<OAgentRegistryDatabase>(database.db);
      executeSqliteQuerySync(
        database.db,
        db
          .insertInto("agent_databases")
          .values({
            agent_id: params.agentId,
            path: storedPath,
            schema_version: params.schemaVersion ?? AUROTRONE_AGENT_SCHEMA_VERSION,
            last_seen_at: lastSeenAt,
            size_bytes: sizeBytes,
          })
          .onConflict((conflict) =>
            conflict.columns(["agent_id", "path"]).doUpdateSet({
              schema_version: params.schemaVersion ?? AUROTRONE_AGENT_SCHEMA_VERSION,
              last_seen_at: lastSeenAt,
              size_bytes: sizeBytes,
            }),
          ),
      );
      recordOAgentDatabaseRegistryMutation(database, "upsert", [params]);
      const onCommitted = observer?.committed;
      if (onCommitted) {
        const receipt = Object.freeze({
          agentId: params.agentId,
          agentPath: params.path,
          stateDatabasePath: database.path,
          stateDatabaseIdentity: requireOStateDatabaseIdentity(database).key,
        });
        if (
          !stageSqliteTransactionState(database.db, {
            stage() {},
            rollback() {},
            commit: () => onCommitted(receipt),
          })
        ) {
          throw new Error(
            "Agent registration requires its canonical transaction publication scope",
          );
        }
      }
      emitOAgentDatabaseRegistryChange(params.agentId, database.db);
    },
    { env: params.env, initializationAgentPaths: [params.path] },
  );
  if (params.admittedDb) {
    const database = { ...params, db: params.admittedDb };
    if (!adoptOAgentDatabaseSchema(database)) {
      setOAgentDatabaseValidation(database);
    }
  } else {
    invalidateOAgentDatabaseValidation(
      params.path,
      "registration without an admitted connection",
    );
  }
}

export function unregisterOAgentDatabase(params: {
  agentId: string;
  path: string;
  env?: NodeJS.ProcessEnv;
}): void {
  runOStateWriteTransaction(
    (database) => {
      const storedPath = resolveRegisteredAgentDatabaseStoredPath(database, params);
      const matchingPaths = [...new Set([storedPath, params.path, path.resolve(params.path)])];
      const db = getNodeSqliteKysely<OAgentRegistryDatabase>(database.db);
      executeSqliteQuerySync(
        database.db,
        db
          .deleteFrom("agent_databases")
          .where("agent_id", "=", params.agentId)
          .where("path", "in", matchingPaths),
      );
      recordOAgentDatabaseRegistryMutation(database, "remove", [params]);
      emitOAgentDatabaseRegistryChange(params.agentId, database.db);
    },
    { env: params.env, initializationAgentPaths: [params.path] },
  );
  invalidateOAgentDatabaseValidation(params.path, "agent database unregistration");
}

export function unregisterOAgentDatabases(params: {
  agentId: string;
  env?: NodeJS.ProcessEnv;
  database?: OStateDatabase;
}): void {
  const options = {
    env: params.env,
    ...(params.database ? { database: params.database, path: params.database.path } : {}),
  };
  const removedPaths = runOStateWriteTransaction((database) => {
    const db = getNodeSqliteKysely<OAgentRegistryDatabase>(database.db);
    const removed = executeSqliteQuerySync(
      database.db,
      db.deleteFrom("agent_databases").where("agent_id", "=", params.agentId).returning("path"),
    );
    recordOAgentDatabaseRegistryMutation(
      database,
      "remove",
      removed.rows.map((row) => ({
        agentId: params.agentId,
        path: resolveORegisteredAgentDatabasePath(database.path, row.path),
      })),
    );
    emitOAgentDatabaseRegistryChange(params.agentId, database.db);
    return removed.rows.map((row) =>
      resolveORegisteredAgentDatabasePath(database.path, row.path),
    );
  }, options);
  invalidateOAgentDatabaseValidationsForAgent(params.agentId, removedPaths);
}
