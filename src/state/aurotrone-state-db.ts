import { existsSync } from "node:fs";
import { withEngineStoreAdmission } from "../infra/database-engine/admission-scope.js";
import { requireNativeDatabaseFile } from "../infra/database-engine/physical-facts.js";
import {
  assertStateDatabaseAccessAllowed,
  withStateDatabaseColdAdmission,
} from "../infra/gateway-state-owner.js";
import type { EngineConnection } from "../infra/sql-connection.js";
import { isPostgresSqlConnection } from "../infra/sql-connection.js";
import {
  normalizeSqliteNonNegativeInteger,
  runWithSqliteBusyTimeout,
  setSqliteBusyTimeout,
  type SqliteLockFailureReporting,
} from "../infra/sqlite-busy-timeout.js";
import { createSqliteLifecycleAggregateError } from "../infra/sqlite-lifecycle-errors.js";
import { captureSqliteReaderOwner } from "../infra/sqlite-reader-lifecycle.js";
import { resolveSqliteInspectionSignal } from "../infra/sqlite-readonly-worker-context.js";
import {
  getAdmittedSqliteSchemaFacts,
  invalidateSqliteSchemaFacts,
} from "../infra/sqlite-schema-facts.js";
import {
  openSqliteReadOnlyDatabase,
  prepareArtifactPreservingSqliteRead,
} from "../infra/sqlite-snapshot-source.js";
import { assertTransactionUsable } from "../infra/sqlite-transaction.js";
import {
  StateSchemaMutationConflictError,
  withStateDatabaseSchemaMaintenance,
  withStateDatabaseSchemaMaintenanceAsync,
} from "../infra/state-database-maintenance.js";
import { getAsyncWorkSignal } from "../shared/async-work-scope.js";
import { isArtifactPreservingStateRead } from "./artifact-preserving-state-reads.js";
import {
  getStateSchemaVersionAdmission,
  readPublishedStateSchemaVersion,
} from "./o-state-db-admission.js";
import {
  getODatabaseMaintenanceScope,
  observeODatabaseMaintenanceResource,
} from "./o-state-db-async-lifecycle.js";
import {
  closeOStateDatabaseByPathAsync,
  AurotroneStateDatabaseCache as stateDbCache,
  recordOStateDatabaseOpenFailure,
} from "./o-state-db-cache.js";
import {
  AUROTRONE_DATABASE_SCHEMA_DOCS_URL,
  AUROTRONE_SQLITE_BUSY_TIMEOUT_MS,
  AUROTRONE_STATE_SCHEMA_VERSION,
  type OStateDatabase,
  type OStateDatabaseOptions,
  type StateWriteTransactionOptions,
} from "./o-state-db-contract.js";
import {
  repairDoctorStateSchema,
  repairDoctorStateSchemaAsync,
} from "./o-state-db-doctor-repair.js";
import { openDoctorStateSchemaReadAdmission } from "./o-state-db-doctor-schema.js";
import { assertStateFileSnapshotAllowed, isStatePostgres } from "./o-state-db-engine.js";
import { assertStateDatabaseSchemaAdmission } from "./o-state-db-existing-schema.js";
import { needsOStateDatabaseSchemaRepair } from "./o-state-db-fast-path.js";
import {
  assertOStateDatabaseForMaintenance,
  markCurrentStateSchemaVersion,
} from "./o-state-db-maintenance.js";
import {
  openUnpublishedStateDatabase,
  openUnpublishedStateDatabaseAsync,
  runStateOpenSteps,
  runStateOpenStepsAsync,
} from "./o-state-db-open.js";
import { ensureOStatePermissions } from "./o-state-db-permissions.js";
import { readOnlyStateDatabase } from "./o-state-db-read-connection.js";
import { withExistingOStateDatabaseReadOnly } from "./o-state-db-readonly.js";
import { repairStateSchema, repairStateSchemaAsync } from "./o-state-db-repair.js";
import {
  assertOStateSchemaRepairAllowed,
  isExistingOStateSchema,
  recordExistingOStateSchemaDatabase,
} from "./o-state-db-schema-policy.js";
import { ensureOStateRuntimeSchema as ensureSchema } from "./o-state-db-schema-runtime.js";
import {
  admitStateSchemaFacts,
  assertSupportedStateSchemaVersion,
  readStateSchemaContentVersion,
} from "./o-state-db-schema-version.js";
import {
  initializeNativeOStateConnection,
  withOStateStartupCheckpointConnection,
} from "./o-state-db-startup-checkpoint.js";
import { runManagedStateTransaction } from "./o-state-db-transaction.js";
import { resolveDatabasePath } from "./o-state-db.paths.js";
import { assertOStateWriteAllowedAtPath } from "./o-state-ownership-preflight.js";
import {
  assertOStateWriteAllowed,
  isOStateWriteContentionError,
} from "./o-state-ownership.js";
import { withPostgresSchemaAdmissionRetry } from "./o-state-postgres-admission.js";
import {
  readStateSchemaPublicationBlocker,
  type StateSchemaPublicationBlocker,
} from "./o-state-schema-publication.js";

export { registerOStateDatabaseLifecycleListener } from "./o-state-db-cache.js";

export { AUROTRONE_DATABASE_SCHEMA_DOCS_URL, AUROTRONE_SQLITE_BUSY_TIMEOUT_MS };
export type {
  OStateDatabase,
  OStateDatabaseOptions,
  OStateDatabaseSchemaMigration,
} from "./o-state-db-contract.js";
export { assertOStateDatabaseForMaintenance } from "./o-state-db-maintenance.js";
export { ensureOStatePermissions } from "./o-state-db-permissions.js";
export { detectOStateDatabaseSchemaMigrations } from "./o-state-db-schema-discovery.js";

const deferredStateDatabases = new WeakSet<EngineConnection>();

type StateSchemaRepairResult = { changes: string[]; warnings: string[]; failure?: unknown };

export function repairOStateDatabaseSchema(
  options: OStateDatabaseOptions & {
    versionMigrationOnly?: boolean;
    integrityCheck?: "quick" | "full";
  } = {},
): StateSchemaRepairResult {
  if (isStatePostgres()) {
    openOStateDatabase(options);
    return { changes: [], warnings: [] };
  }
  return repairDoctorStateSchema(options, options.versionMigrationOnly ? "version" : "doctor");
}

export async function repairOStateDatabaseIndexesForDoctor(
  options: OStateDatabaseOptions & { integrityCheck?: "quick" | "full" } = {},
): Promise<StateSchemaRepairResult> {
  if (isStatePostgres()) {
    await openOStateDatabaseForDoctor(options);
    return { changes: [], warnings: [] };
  }
  return repairDoctorStateSchemaAsync(options, "indexes");
}

export async function repairOStateDatabaseReadabilityForDoctor(
  options: OStateDatabaseOptions & { integrityCheck?: "quick" | "full" } = {},
): Promise<StateSchemaRepairResult> {
  if (isStatePostgres()) {
    await openOStateDatabaseForDoctor(options);
    return { changes: [], warnings: [] };
  }
  return repairDoctorStateSchemaAsync(options, "readability");
}

export async function prepareOStateDatabaseSchema(
  options: OStateDatabaseOptions & {
    integrityCheck?: "quick" | "full";
    legacyCronDefaultStoreKey?: string;
  } = {},
  mode: "automatic" | "doctor-preparation" | "doctor" = "automatic",
): Promise<StateSchemaRepairResult> {
  if (isStatePostgres()) {
    await openOStateDatabaseForDoctor(options);
    return { changes: [], warnings: [] };
  }
  const env = options.env ?? process.env;
  const pathname = resolveDatabasePath(options);
  assertOStateSchemaRepairAllowed(pathname);
  if (!existsSync(pathname)) {
    return { changes: [], warnings: [] };
  }

  const scope = mode === "automatic" ? "automatic" : "doctor";
  await assertOStateWriteAllowedAtPath({
    databasePath: pathname,
    env,
    recoverOrphanedSidecars: false,
    ...(scope === "doctor"
      ? { openStateSchemaReadAdmission: openDoctorStateSchemaReadAdmission }
      : {}),
  });
  let repairStarted = false;
  try {
    let needsRepair =
      mode === "doctor" &&
      (
        await (
          await import("./o-state-db-doctor-repair-plan.js")
        ).planOStateDatabaseDoctorRepair({ env, integrityCheck: options.integrityCheck })
      ).decision !== "none";
    if (mode === "doctor" && !needsRepair) {
      return { changes: [], warnings: [] };
    }
    if (mode === "doctor-preparation") {
      try {
        stateDbCache.assertOStateDatabaseFreshOpenAllowedAtPath(pathname, env);
      } catch {
        needsRepair = true;
      }
    }
    if (
      !needsRepair &&
      !(await needsOStateDatabaseSchemaRepair(pathname, scope, options.integrityCheck))
    ) {
      return { changes: [], warnings: [] };
    }
    repairStarted = true;
    await closeOStateDatabaseByPathAsync(pathname);
    const repairArgs: Parameters<typeof repairStateSchema> = [
      pathname,
      env,
      scope,
      options.integrityCheck,
      options.legacyCronDefaultStoreKey,
    ];
    return scope === "automatic"
      ? withStateDatabaseSchemaMaintenance({ databasePath: pathname }, () =>
          repairStateSchema(...repairArgs),
        )
      : await withStateDatabaseSchemaMaintenanceAsync({ databasePath: pathname }, () =>
          repairStateSchemaAsync(...repairArgs),
        );
  } finally {
    if (repairStarted) {
      await closeOStateDatabaseByPathAsync(pathname);
    }
  }
}

export function withOStateStartupMigrationCheckpointDatabase<T>(
  callback: (db: EngineConnection) => T,
  options: OStateDatabaseOptions & {
    atomic?: boolean;
    retireOnClose?: boolean;
    singleStatement?: true;
  } = {},
): T {
  assertOStateSchemaRepairAllowed(resolveDatabasePath(options));
  if (isStatePostgres()) {
    return withEngineStoreAdmission(() => {
      const database = openOStateDatabase(options);
      try {
        return runOStateWriteTransaction(({ db }) => callback(db), { ...options, database });
      } finally {
        if (options.retireOnClose) {
          stateDbCache.retireOStateDatabaseByPath(database.path);
        }
      }
    });
  }
  const database = getOStateDatabaseIfOpen(options);
  if (database && isPostgresSqlConnection(database.db)) {
    requireNativeDatabaseFile("postgres", "repair");
  }
  if (
    database &&
    getAdmittedSqliteSchemaFacts(database.db)?.userVersion === AUROTRONE_STATE_SCHEMA_VERSION
  ) {
    const result = runOStateWriteTransaction(
      ({ db }) => {
        if (isPostgresSqlConnection(db)) {
          requireNativeDatabaseFile("postgres", "repair");
        }
        return callback(db);
      },
      { env: options.env, path: database.path },
      {
        operationLabel: "state.startup-checkpoint.write",
        singleStatement: options.singleStatement,
      },
    );
    if (options.retireOnClose) {
      stateDbCache.retireOStateDatabaseByPath(database.path);
    }
    return result;
  }
  return withOStateStartupCheckpointConnection(callback, options, ensureSchema);
}

export function initializeNativeOStateDatabase(
  options: OStateDatabaseOptions = {},
): void {
  if (isStatePostgres()) {
    requireNativeDatabaseFile("postgres", "repair");
  }
  initializeNativeOStateConnection(options, (db, pathname, env, initialization) =>
    ensureSchema(db, pathname, env, initialization, AUROTRONE_SQLITE_BUSY_TIMEOUT_MS, true),
  );
}

export { openExistingOStateDatabaseReadOnly } from "./o-state-db-read-connection.js";

type StateDatabaseOpenStep = {
  run(): OStateDatabase;
  runAsync(): Promise<OStateDatabase>;
};

function openOStateDatabaseWithBusyTimeout(
  ...args: Parameters<typeof openStateDatabaseSteps>
): OStateDatabase {
  return runStateOpenSteps(openStateDatabaseSteps(...args));
}

type DoctorStateDatabaseOpenOptions = OStateDatabaseOptions & {
  clientCredentialMigrationFromVersion?: number;
};

export async function openOStateDatabaseForDoctor(
  options: DoctorStateDatabaseOpenOptions = {},
): Promise<OStateDatabase> {
  const signal = resolveSqliteInspectionSignal(getAsyncWorkSignal());
  await prepareArtifactPreservingSqliteRead(
    options.database?.path ?? resolveDatabasePath(options),
    signal,
  );
  return runStateOpenStepsAsync(openStateDatabaseSteps(options));
}

function* openStateDatabaseSteps(
  options: DoctorStateDatabaseOpenOptions = {},
  busyTimeoutMs = AUROTRONE_SQLITE_BUSY_TIMEOUT_MS,
  lockFailureReporting: SqliteLockFailureReporting = "report",
  remainingColdAdmissionTimeout?: () => number,
): Generator<StateDatabaseOpenStep, OStateDatabase, OStateDatabase> {
  getODatabaseMaintenanceScope()?.assertAdmission();
  const env = options.env ?? process.env;
  const pathname = options.database?.path ?? resolveDatabasePath(options);
  if (isArtifactPreservingStateRead("agent", pathname)) {
    assertStateFileSnapshotAllowed();
    stateDbCache.assertOStateDatabaseFreshOpenAllowedAtPath(pathname, env);
    const db = openSqliteReadOnlyDatabase(pathname, { timeout: busyTimeoutMs });
    assertSupportedStateSchemaVersion(db, pathname);
    return readOnlyStateDatabase({ db, path: pathname }, () => {
      db.close();
      return true;
    });
  }
  const existingSchema = !options.database && isExistingOStateSchema(pathname);
  const cached = options.database ?? stateDbCache.getCachedOStateDatabase(pathname);
  if (cached && (options.database || cached.db.isOpen)) {
    if (!options.database) {
      stateDbCache.assertOStateDatabaseOpenAllowed(pathname);
    }
    assertStateDatabaseSchemaAdmission(cached);
    assertOStateWriteAllowed({
      database: cached.db,
      databasePath: pathname,
      env,
      schemaReady: stateDbCache.isOStateDatabaseSchemaReady(cached),
    });
    observeODatabaseMaintenanceResource(cached.db);
    if (options.database) {
      stateDbCache.touchStateDatabase(cached);
    } else if (!existingSchema && deferredStateDatabases.has(cached.db)) {
      reconcileOStateSchemaPublication(options);
      if (
        getStateSchemaVersionAdmission(cached.db)?.userVersion === AUROTRONE_STATE_SCHEMA_VERSION
      ) {
        deferredStateDatabases.delete(cached.db);
      }
    }
    return cached;
  }
  let unpublished: OStateDatabase | undefined;
  try {
    const open = <T>(
      remaining: () => number,
      acquire: (params: Parameters<typeof openUnpublishedStateDatabase>[0]) => T,
    ) => {
      getODatabaseMaintenanceScope()?.assertAdmission();
      stateDbCache.assertOStateDatabaseOpenAllowed(pathname);
      stateDbCache.assertOStateDatabaseFreshOpenAllowedAtPath(pathname, env);
      if (cached) {
        stateDbCache.closeStaleCachedOStateDatabase(cached);
      }
      return acquire({
        pathname,
        env,
        busyTimeoutMs: remaining(),
        lockFailureReporting,
        existingSchema,
        initializationAgentPaths: options.initializationAgentPaths,
        clientCredentialMigrationFromVersion: options.clientCredentialMigrationFromVersion,
        ensureSchema: (database, initialization, credentialCustody) =>
          ensureSchema(
            database,
            pathname,
            env,
            initialization,
            remaining(),
            false,
            undefined,
            credentialCustody,
          ),
        recordOpenFailure: recordOStateDatabaseOpenFailure,
      });
    };
    const acquire = <T>(read: (params: Parameters<typeof openUnpublishedStateDatabase>[0]) => T) =>
      remainingColdAdmissionTimeout
        ? open(remainingColdAdmissionTimeout, read)
        : withStateDatabaseColdAdmission({ databasePath: pathname, busyTimeoutMs }, (remaining) =>
            open(remaining, read),
          );
    unpublished = yield {
      run() {
        return acquire(openUnpublishedStateDatabase);
      },
      runAsync() {
        return acquire(openUnpublishedStateDatabaseAsync);
      },
    };
    resolveSqliteInspectionSignal(getAsyncWorkSignal())?.throwIfAborted();
    getODatabaseMaintenanceScope()?.assertAdmission();
    if (!isPostgresSqlConnection(unpublished.db)) {
      setSqliteBusyTimeout(unpublished.db, busyTimeoutMs);
    }
  } catch (error) {
    if (lockFailureReporting === "report" || !isOStateWriteContentionError(error)) {
      stateDbCache.recordOStateDatabaseLifecycleOpenError(pathname, error);
    }
    if (unpublished) {
      const errors = stateDbCache.closeUnpublishedOStateDatabaseHandle(unpublished);
      if (errors.length > 0) {
        throw createSqliteLifecycleAggregateError(
          [error, ...errors],
          `Fresh Aurotrone state database open failed releasing access and closing its unpublished handle for ${pathname}.`,
          error,
        );
      }
    }
    throw error;
  }
  if (existingSchema) {
    recordExistingOStateSchemaDatabase(unpublished.db, pathname);
  }
  const database = stateDbCache.publishOStateDatabase(unpublished, env);
  try {
    if (
      !existingSchema &&
      readPublishedStateSchemaVersion(database.db) < AUROTRONE_STATE_SCHEMA_VERSION
    ) {
      deferredStateDatabases.add(database.db);
      reconcileOStateSchemaPublication(options);
    }
    return database;
  } catch (error) {
    if (database.db.isOpen && !isPostgresSqlConnection(database.db)) {
      setSqliteBusyTimeout(database.db, AUROTRONE_SQLITE_BUSY_TIMEOUT_MS);
    }
    throw error;
  }
}

export function openOStateDatabase(
  options: OStateDatabaseOptions = {},
): OStateDatabase {
  return openOStateDatabaseWithBusyTimeout(options);
}

export function reconcileOStateSchemaPublication(
  options: OStateDatabaseOptions = {},
): StateSchemaPublicationBlocker | undefined {
  if (isExistingOStateSchema(options.database?.path ?? resolveDatabasePath(options))) {
    return undefined;
  }
  const pending = withExistingOStateDatabaseReadOnly(({ db }) => {
    if (
      readPublishedStateSchemaVersion(db) >= AUROTRONE_STATE_SCHEMA_VERSION ||
      readStateSchemaContentVersion(db) < AUROTRONE_STATE_SCHEMA_VERSION
    ) {
      return undefined;
    }
    if (isPostgresSqlConnection(db)) {
      requireNativeDatabaseFile("postgres", "repair");
    }
    return { blocker: readStateSchemaPublicationBlocker(db) };
  }, options);
  if (!pending || pending.blocker) {
    return pending?.blocker;
  }
  const pathname = resolveDatabasePath(options);
  try {
    return withStateDatabaseSchemaMaintenance({ databasePath: pathname }, () =>
      runOStateWriteTransaction(
        ({ db }) => {
          if (isPostgresSqlConnection(db)) {
            requireNativeDatabaseFile("postgres", "repair");
          }
          const blocker = readStateSchemaPublicationBlocker(db);
          if (blocker) {
            return blocker;
          }
          assertOStateDatabaseForMaintenance(db, { pathname });
          markCurrentStateSchemaVersion(db);
          return undefined;
        },
        options,
        { operationLabel: "state.schema.publish" },
      ),
    );
  } catch (error) {
    if (error instanceof StateSchemaMutationConflictError) {
      return undefined;
    }
    throw error;
  }
}

export function runWithOStateBusyTimeout<T>(
  operation: (database: OStateDatabase) => T,
  options: OStateDatabaseOptions,
  busyTimeoutMs: number,
): T {
  if (
    isArtifactPreservingStateRead("agent", options.database?.path ?? resolveDatabasePath(options))
  ) {
    return operation(openOStateDatabaseWithBusyTimeout(options, busyTimeoutMs));
  }
  getODatabaseMaintenanceScope()?.assertAdmission();
  const normalizedTimeoutMs = normalizeSqliteNonNegativeInteger(busyTimeoutMs, "busyTimeoutMs");
  const existing = options.database ?? getOStateDatabaseIfOpen(options);
  if (existing) {
    assertStateDatabaseSchemaAdmission(existing);
    const execute = () => {
      observeODatabaseMaintenanceResource(existing.db);
      stateDbCache.touchStateDatabase(existing);
      return operation(existing);
    };
    if (isPostgresSqlConnection(existing.db)) {
      return execute();
    }
    return runWithSqliteBusyTimeout(existing.db, normalizedTimeoutMs, execute, {
      lockFailureReporting: "suppress",
    });
  }
  const opened = openOStateDatabaseWithBusyTimeout(options, normalizedTimeoutMs, "suppress");
  try {
    if (isPostgresSqlConnection(opened.db)) {
      return operation(opened);
    }
    return runWithSqliteBusyTimeout(opened.db, normalizedTimeoutMs, () => operation(opened), {
      lockFailureReporting: "suppress",
    });
  } finally {
    if (opened.db.isOpen && !isPostgresSqlConnection(opened.db)) {
      setSqliteBusyTimeout(opened.db, AUROTRONE_SQLITE_BUSY_TIMEOUT_MS);
    }
  }
}

export function runOStateWriteTransaction<T>(
  operation: (database: OStateDatabase) => T,
  options: OStateDatabaseOptions = {},
  transactionOptions: StateWriteTransactionOptions = {},
): T {
  if (
    isArtifactPreservingStateRead("agent", options.database?.path ?? resolveDatabasePath(options))
  ) {
    throw new Error("Programming error: shared-state write during artifact-preserving inspection.");
  }
  getODatabaseMaintenanceScope()?.assertAdmission();
  const existing = options.database ?? getOStateDatabaseIfOpen(options);
  if (existing) {
    isExistingOStateSchema(existing.path, existing.db);
    if (options.database) {
      assertStateDatabaseAccessAllowed(existing.path);
    }
  }
  let database = existing;
  let callbackEntered = false;
  let committed: { database: OStateDatabase; value: T };
  const execute = (remaining?: () => number) => {
    const acquired =
      database ??
      openOStateDatabaseWithBusyTimeout(
        options,
        AUROTRONE_SQLITE_BUSY_TIMEOUT_MS,
        "report",
        remaining,
      );
    database = acquired;
    const write = () =>
      runManagedStateTransaction(
        acquired.db,
        () => {
          if (isPostgresSqlConnection(acquired.db)) {
            admitStateSchemaFacts(acquired.db, acquired.path);
          }
          assertStateDatabaseSchemaAdmission(acquired);
          if (!options.database) {
            getOStateDatabaseIfOpen(options);
          }
          assertOStateWriteAllowed({
            database: acquired.db,
            databasePath: acquired.path,
            env: options.env ?? process.env,
            schemaReady: stateDbCache.isOStateDatabaseSchemaReady(acquired),
          });
          observeODatabaseMaintenanceResource(acquired.db);
          if (options.database) {
            stateDbCache.touchStateDatabase(acquired);
          }
          callbackEntered = true;
          return operation(acquired);
        },
        {
          databaseLabel: acquired.path,
          ...transactionOptions,
          ...(remaining ? { busyTimeoutMs: remaining() } : {}),
          operationLabel:
            transactionOptions.operationLabel ??
            captureSqliteReaderOwner()?.operation ??
            "state.write",
        },
      );
    const value = isPostgresSqlConnection(acquired.db)
      ? withPostgresSchemaAdmissionRetry(acquired.db, write, () => !callbackEntered)
      : write();
    return { database: acquired, value };
  };
  try {
    committed = existing
      ? execute()
      : withStateDatabaseColdAdmission(
          {
            databasePath: resolveDatabasePath(options),
            busyTimeoutMs: transactionOptions.busyTimeoutMs ?? AUROTRONE_SQLITE_BUSY_TIMEOUT_MS,
            canRetry() {
              if (
                callbackEntered ||
                (database && (!database.db.isOpen || database.db.isTransaction))
              ) {
                return false;
              }
              if (database) {
                assertTransactionUsable(database.db);
                if (!isPostgresSqlConnection(database.db)) {
                  invalidateSqliteSchemaFacts(database.db);
                }
                stateDbCache.closeOStateDatabaseByPath(database.path);
                database = undefined;
              }
              return true;
            },
          },
          execute,
        );
  } catch (error) {
    if (database) {
      stateDbCache.evictOStateDatabaseAfterCorruption(database, error);
    }
    throw error;
  }
  try {
    if (!isExistingOStateSchema(committed.database.path, committed.database.db)) {
      ensureOStatePermissions(committed.database.path, options.env ?? process.env);
    }
  } catch {}
  return committed.value;
}

function getOStateDatabaseIfOpen(
  options: OStateDatabaseOptions = {},
): OStateDatabase | undefined {
  const pathname = resolveDatabasePath(options);
  isExistingOStateSchema(pathname);
  const cached = stateDbCache.getCachedOStateDatabase(pathname);
  if (cached?.db.isOpen) {
    isExistingOStateSchema(cached.path, cached.db);
  }
  return cached?.db.isOpen ? cached : undefined;
}

export {
  clearOStateDatabaseOpenFailure,
  closeOStateDatabaseByPathAsync,
  closeOStateDatabase,
  closeOStateDatabaseAsync,
  isOStateDatabaseOpen,
  closeOStateDatabaseForTest,
} from "./o-state-db-cache.js";
