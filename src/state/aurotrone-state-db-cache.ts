import {
  assertStateDatabaseAccessAllowed,
  assertStateDatabaseReadAllowed,
  type PreparedStateDatabaseReadAccess,
} from "../infra/gateway-state-owner.js";
import { registerNodeSqliteKyselyQueryErrorHandler } from "../infra/kysely-sync-cache-state.js";
import { registerProcessExitCleanup } from "../infra/process-exit-cleanup.js";
import { isPostgresSqlConnection, type EngineConnection } from "../infra/sql-connection.js";
import {
  observeSqliteDatabaseAdmissionLocation,
  retireSqliteDatabaseDescriptorCustody,
} from "../infra/sqlite-database-admission.js";
import { isSqliteCorruptionError } from "../infra/sqlite-error-diagnostics.js";
import { throwSqliteLifecycleErrors } from "../infra/sqlite-lifecycle-errors.js";
import { createSqliteTerminalOpenLatch } from "../infra/sqlite-terminal-open-latch.js";
import type { DatabasePathIdentity } from "../infra/sqlite-worker-identity.js";
import { readGlobalSingleton, resolveGlobalSingleton } from "../shared/global-singleton.js";
import { OQuarantineReadCleanupError } from "./o-quarantine-error.js";
import { readODatabaseQuarantineFailure } from "./o-quarantine-store.js";
import {
  createOStateDatabaseAsyncLifecycle,
  getODatabaseMaintenanceScope,
  isODatabaseMaintenanceResourceOwned,
  observeODatabaseMaintenanceResource,
  type OStateDatabaseReadAdmission,
} from "./o-state-db-async-lifecycle.js";
import {
  assertStateDatabaseBorrowersReleased,
  createStateDatabaseRetainer,
  joinStateDatabaseBorrowersReleased,
  type StateDatabaseBorrowers,
} from "./o-state-db-borrow.js";
import { createStateDatabaseCacheAdmission } from "./o-state-db-cache.admission.js";
import { createStateDatabaseIdleRetirement } from "./o-state-db-cache.idle.js";
import type { StateDatabaseLifecycle } from "./o-state-db-cache.types.js";
import { createStateDatabaseWalOwner } from "./o-state-db-cache.wal.js";
import {
  STATE_DATABASE_LIFECYCLE_KEY,
  type OStateDatabase,
  type OStateDatabaseCloseOptions,
  type OStateDatabaseLifecycleEvent,
  type StateDatabaseHandle,
} from "./o-state-db-contract.js";
import {
  closeStateDatabaseHandle,
  readTrackedStateDatabaseIdentity,
} from "./o-state-db-handle.js";
import { invalidateOStateRuntimeIntegrity } from "./o-state-db-integrity-admission.js";
import { retainSqliteDatabaseRemovalExclusion } from "./o-state-db-removal-exclusion.js";
import { assertExistingOStateSchemaCacheAdmission } from "./o-state-db-schema-policy.js";
import { AurotroneStateSnapshotOwners } from "./o-state-db-snapshot-owner.js";
import { resolveDatabasePath } from "./o-state-db.paths.js";
import type { OStateWorkerContext } from "./o-state-worker-context.types.js";

const stateDatabaseLifecycle = resolveGlobalSingleton<StateDatabaseLifecycle>(
  STATE_DATABASE_LIFECYCLE_KEY,
  () => ({
    cachedDatabases: new Map<string, OStateDatabase>(),
    retainedDatabaseHandles: new Map<EngineConnection, StateDatabaseHandle>(),
    idleTimers: new WeakMap(),
    idleReferences: new WeakMap(),
    unregisterRetainedExitClose: undefined,
    databaseIdentities: new WeakMap<EngineConnection, DatabasePathIdentity>(),
    borrowers: new WeakMap<EngineConnection, StateDatabaseBorrowers>(),
    databaseLifecycleListeners: new Set<(event: OStateDatabaseLifecycleEvent) => void>(),
    terminalOpenLatch: createSqliteTerminalOpenLatch({
      closeByPath: (pathname, error) => cacheAdmission.closeTerminalFailure(pathname, error),
    }),
    asyncResources: createOStateDatabaseAsyncLifecycle(),
  }),
  () => closeOStateDatabaseAsync(),
  "shared-state",
);
const {
  cachedDatabases,
  retainedDatabaseHandles,
  idleTimers,
  idleReferences,
  databaseIdentities,
  borrowers,
  databaseLifecycleListeners,
  terminalOpenLatch,
  asyncResources,
} = stateDatabaseLifecycle;

const { touch: touchStateDatabase, retain: retainOStateDatabaseForIdle } =
  createStateDatabaseIdleRetirement(stateDatabaseLifecycle, retireOStateDatabaseHandle);
const {
  register: registerStateDatabaseWalAdmission,
  readHealth: readOStateWalHealth,
  ownRetirement: ownStateDatabaseRetirement,
  stop: stopOStateDatabaseMaintenance,
} = createStateDatabaseWalOwner(
  stateDatabaseLifecycle,
  retainOStateDatabaseForIdle,
  requireOStateDatabaseIdentity,
);
export { readOStateWalHealth, retainOStateDatabaseForIdle };

function notifyOStateDatabaseLifecycle(event: OStateDatabaseLifecycleEvent): void {
  const notification =
    event.kind === "open-error"
      ? { ...event, identity: event.identity ?? asyncResources.knownIdentity(event.path) }
      : event;
  for (const listener of databaseLifecycleListeners) {
    listener(notification);
  }
}

function notifyOStateDatabaseClosed(database: StateDatabaseHandle): void {
  notifyOStateDatabaseLifecycle({
    kind: "closed",
    path: database.path,
    identity: requireOStateDatabaseIdentity(database),
  });
}

export function requireOStateDatabaseIdentity(
  database: Pick<StateDatabaseHandle, "db">,
): DatabasePathIdentity {
  const identity = databaseIdentities.get(database.db);
  if (!identity) {
    throw new Error("Published shared-state owner has no recorded database identity");
  }
  return identity;
}

const cacheAdmission = createStateDatabaseCacheAdmission({
  cachedDatabases,
  evict: evictCachedOStateDatabase,
  invalidate: (pathname) => asyncResources.invalidate(pathname),
  notifyTerminalFailure: (pathname, error) =>
    notifyOStateDatabaseLifecycle({
      kind: "terminal-failure",
      path: pathname,
      error,
      identity: asyncResources.knownIdentity(pathname),
    }),
});

export function registerOStateDatabaseLifecycleListener(
  listener: (event: OStateDatabaseLifecycleEvent) => void,
): () => void {
  databaseLifecycleListeners.add(listener);
  for (const database of cachedDatabases.values()) {
    if (database.db.isOpen) {
      listener({
        kind: "opened",
        database,
        identity: requireOStateDatabaseIdentity(database),
      });
    }
  }
  return () => databaseLifecycleListeners.delete(listener);
}

export function registerOStatePathCacheInvalidation<Key, Value extends { path: string }>(
  cache: Map<Key, Value>,
): () => void {
  return registerOStateDatabaseLifecycleListener((event) => {
    if (event.kind !== "opened") {
      for (const [key, value] of cache) {
        if (value.path === (event.identity?.canonicalPath ?? event.path)) {
          cache.delete(key);
        }
      }
    }
  });
}

function retainStateDatabaseClose(database: StateDatabaseHandle): void {
  retainedDatabaseHandles.set(database.db, database);
  stateDatabaseLifecycle.unregisterRetainedExitClose ??= registerProcessExitCleanup(
    closeOStateDatabase,
  );
}

function ownMaintenanceStateDatabaseHandle(database: StateDatabaseHandle): void {
  getODatabaseMaintenanceScope()?.own(database.db, "shared-handles", async () => {
    const closingScope = getODatabaseMaintenanceScope();
    if (!closingScope || !isODatabaseMaintenanceResourceOwned(database.db, closingScope)) {
      return;
    }
    if (
      cachedDatabases.get(database.path) === database ||
      retainedDatabaseHandles.get(database.db) === database
    ) {
      await database.walMaintenance?.stop();
      if (
        isODatabaseMaintenanceResourceOwned(database.db, closingScope) &&
        (cachedDatabases.get(database.path) === database ||
          retainedDatabaseHandles.get(database.db) === database)
      ) {
        retireOStateDatabaseHandle(database, false);
      }
    }
  });
}

function closeUnpublishedOStateDatabaseHandle(database: StateDatabaseHandle): unknown[] {
  const errors = closeOStateDatabaseHandle(database);
  if (retainedDatabaseHandles.get(database.db) === database) {
    ownMaintenanceStateDatabaseHandle(database);
  }
  return errors;
}

export const {
  retain: retainOStateDatabase,
  borrowForRead: borrowOStateDatabaseForAsyncRead,
  retainForIndependentRead: retainOStateDatabaseForIndependentRead,
} = createStateDatabaseRetainer(stateDatabaseLifecycle, {
  assertOpen(pathname, ownership, access) {
    assertOStateDatabaseOpenAllowed(pathname, ownership, access);
    assertExistingOStateSchemaCacheAdmission(pathname, stateDatabaseLifecycle);
  },
  capture: (pathname) => asyncResources.capture(pathname),
  retire: retireOStateDatabaseHandle,
  retainFailed: retainStateDatabaseClose,
  ownRetirement: ownStateDatabaseRetirement,
  touch: touchStateDatabase,
});

function closeOStateDatabaseHandle(
  database: StateDatabaseHandle,
  options?: Parameters<OStateDatabase["walMaintenance"]["close"]>[0],
): unknown[] {
  clearTimeout(idleTimers.get(database.db));
  idleTimers.delete(database.db);
  try {
    assertStateDatabaseBorrowersReleased(borrowers.get(database.db), database.path);
  } catch (error) {
    const owner = borrowers.get(database.db);
    if (owner) {
      owner.retiring = true;
      owner.retirement = {
        ordinary: true,
        isCurrent: () => true,
        retire: () => {
          throwSqliteLifecycleErrors(
            closeOStateDatabaseHandle(database, options),
            `Aurotrone state database cleanup failed for ${database.path}.`,
          );
          owner.cleanupComplete = true;
          borrowers.delete(database.db);
        },
      };
    }
    retainStateDatabaseClose(database);
    return [error];
  }
  idleReferences.delete(database.db);
  AurotroneStateSnapshotOwners.release(database.db);
  const { errors, cleanupPending } = closeStateDatabaseHandle(database, options);
  if (database.db.isOpen || cleanupPending) {
    retainStateDatabaseClose(database);
  } else {
    retainedDatabaseHandles.delete(database.db);
  }
  if (cachedDatabases.get(database.path)?.db === database.db) {
    cachedDatabases.delete(database.path);
  }
  if (retainedDatabaseHandles.size === 0) {
    stateDatabaseLifecycle.unregisterRetainedExitClose?.();
    stateDatabaseLifecycle.unregisterRetainedExitClose = undefined;
  }
  return errors;
}

function evictCachedOStateDatabase(database: OStateDatabase): boolean {
  if (!isPostgresSqlConnection(database.db)) {
    invalidateOStateRuntimeIntegrity(database.db);
  }
  if (cachedDatabases.get(database.path) !== database) {
    return false;
  }
  asyncResources.invalidate(database.path);
  cachedDatabases.delete(database.path);
  notifyOStateDatabaseClosed(database);
  closeOStateDatabaseHandle(database, { checkpointMode: "PASSIVE" });
  return true;
}

function evictOStateDatabaseAfterCorruption(
  database: OStateDatabase,
  error: unknown,
): boolean {
  return isSqliteCorruptionError(error) && evictCachedOStateDatabase(database);
}

function publishOStateDatabase(
  database: OStateDatabase,
  env: NodeJS.ProcessEnv,
): OStateDatabase {
  const { db, path: pathname } = database;
  const { identity, admission } = asyncResources.publish(pathname);
  databaseIdentities.set(db, readTrackedStateDatabaseIdentity(db) ?? identity);
  cachedDatabases.set(pathname, database);
  registerStateDatabaseWalAdmission(database, identity, admission, env);
  touchStateDatabase(database);
  AurotroneStateSnapshotOwners.register(database, () => cachedDatabases.get(pathname));
  ownMaintenanceStateDatabaseHandle(database);
  notifyOStateDatabaseLifecycle({ kind: "opened", database, identity });
  if (!isPostgresSqlConnection(db)) {
    registerNodeSqliteKyselyQueryErrorHandler(db, (error) => {
      if (!db.isTransaction && isSqliteCorruptionError(error)) {
        evictCachedOStateDatabase(database);
      }
    });
  }
  terminalOpenLatch.clear(pathname);
  return database;
}

function getCachedOStateDatabase(
  pathname: string,
  options?: { readOnly: true },
): OStateDatabase | undefined {
  const resolvedPath = resolveDatabasePath({ path: pathname });
  const runtimeFailure = terminalOpenLatch.get(resolvedPath);
  if (runtimeFailure) {
    throw runtimeFailure;
  }
  const database = readCachedOStateDatabase(resolvedPath, options?.readOnly === true);
  if (database) {
    touchStateDatabase(database);
  }
  return database;
}

function readCachedOStateDatabase(
  resolvedPath: string,
  readOnly: boolean,
): OStateDatabase | undefined {
  const maintenance = getODatabaseMaintenanceScope();
  if (readOnly) {
    maintenance?.assertReadAdmission();
  } else {
    maintenance?.assertAdmission();
  }
  assertExistingOStateSchemaCacheAdmission(resolvedPath, stateDatabaseLifecycle);
  const database = cachedDatabases.get(resolvedPath);
  if (database && borrowers.get(database.db)?.retiring) {
    throw new Error(`Aurotrone state database native borrower cleanup is pending: ${resolvedPath}`);
  }
  return database;
}

export function prepareOStateCachedRead(pathname: string) {
  const resolvedPath = resolveDatabasePath({ path: pathname });
  getCachedOStateDatabase(resolvedPath, { readOnly: true });
  const admission = asyncResources.capture(resolvedPath);
  return () => {
    admission.assertCurrent();
    return readCachedOStateDatabase(resolvedPath, true);
  };
}

function withCachedOStateDatabase<T>(
  pathname: string,
  options: { readOnly: true } | undefined,
  operation: (database: OStateDatabase) => T,
): T | undefined {
  const database = getCachedOStateDatabase(pathname, options);
  return database && cacheAdmission.read(database, operation);
}

function getOStateDatabaseIfOpenAtPath(pathname: string): OStateDatabase | undefined {
  const cached = getCachedOStateDatabase(pathname);
  observeODatabaseMaintenanceResource(cached?.db.isOpen ? cached.db : undefined);
  return cached?.db.isOpen ? cached : undefined;
}

function closeStaleCachedOStateDatabase(database: OStateDatabase): void {
  if (cachedDatabases.get(database.path) !== database) {
    return;
  }
  asyncResources.invalidate(database.path);
  const errors = closeOStateDatabaseHandle(database);
  notifyOStateDatabaseClosed(database);
  throwSqliteLifecycleErrors(
    errors,
    `Stale Aurotrone state database cleanup failed for ${database.path}.`,
  );
}

export function recordOStateDatabaseOpenFailure(pathname: string, error: Error): void {
  terminalOpenLatch.record(resolveDatabasePath({ path: pathname }), error);
}

export function clearOStateDatabaseOpenFailure(pathname: string): void {
  const resolvedPath = resolveDatabasePath({ path: pathname });
  terminalOpenLatch.clear(resolvedPath);
  asyncResources.invalidate(resolvedPath);
  notifyOStateDatabaseLifecycle({
    kind: "failure-cleared",
    path: resolvedPath,
    identity: asyncResources.knownIdentity(resolvedPath),
  });
}

export async function getOStateDatabaseTerminalFailureAsync(
  context: OStateWorkerContext,
  signal?: AbortSignal,
): Promise<Error | undefined> {
  context.admission.assertCurrent();
  signal?.throwIfAborted();
  return terminalOpenLatch.get(context.admission.databasePath);
}

function assertOStateDatabaseOpenAllowed(
  pathname: string,
  ownership?: "cached-read",
  access?: PreparedStateDatabaseReadAccess,
): void {
  const resolvedPath = resolveDatabasePath({ path: pathname });
  const assertAllowed =
    ownership === "cached-read" ? assertStateDatabaseReadAllowed : assertStateDatabaseAccessAllowed;
  if (ownership === "cached-read" && access) {
    access.assertReadAllowed();
  } else {
    assertAllowed(pathname);
  }
  const { identity } = asyncResources.capture(resolvedPath);
  const terminalFailure = terminalOpenLatch.get(resolvedPath);
  if (terminalFailure) {
    throw terminalFailure;
  }
  for (const database of retainedDatabaseHandles.values()) {
    if (
      borrowers.get(database.db)?.retiring &&
      (database.path === resolvedPath || databaseIdentities.get(database.db)?.key === identity.key)
    ) {
      throw new Error(`Aurotrone state database native borrower cleanup is pending: ${pathname}`);
    }
  }
}

function recordOStateDatabaseLifecycleOpenError(pathname: string, error: unknown): void {
  const resolvedPath = resolveDatabasePath({ path: pathname });
  notifyOStateDatabaseLifecycle({ kind: "open-error", path: resolvedPath, error });
}

function assertOStateDatabaseFreshOpenAllowedAtPath(
  pathname: string,
  env: NodeJS.ProcessEnv,
  onNativeCleanupFailure?: (error: OQuarantineReadCleanupError) => void,
  refreshQuarantineIdentity?: true,
): void {
  assertOStateDatabaseOpenAllowed(pathname);
  let quarantineFailure: Error | undefined;
  try {
    const options = { env, refreshIdentity: refreshQuarantineIdentity };
    quarantineFailure = readODatabaseQuarantineFailure("state", pathname, options);
  } catch (error) {
    if (!(error instanceof OQuarantineReadCleanupError)) {
      throw error;
    }
    onNativeCleanupFailure?.(error);
  }
  if (quarantineFailure?.cause instanceof OQuarantineReadCleanupError) {
    onNativeCleanupFailure?.(quarantineFailure.cause);
  }
  if (quarantineFailure) {
    cacheAdmission.closeTerminalFailure(pathname, quarantineFailure);
    throw quarantineFailure;
  }
}

function retireOStateDatabaseHandle(
  database: StateDatabaseHandle,
  retireAdmission = true,
  options?: OStateDatabaseCloseOptions,
): void {
  assertStateDatabaseBorrowersReleased(borrowers.get(database.db), database.path);
  const borrowedOwner = borrowers.get(database.db);
  try {
    const wasCached = cachedDatabases.get(database.path)?.db === database.db;
    if (retireAdmission) {
      asyncResources.invalidate(database.path);
    }
    const errors = closeOStateDatabaseHandle(database, options);
    if (wasCached && retireAdmission) {
      try {
        notifyOStateDatabaseClosed(database);
      } catch (error) {
        errors.push(error);
      }
    }
    throwSqliteLifecycleErrors(
      errors,
      `Aurotrone state database cleanup failed for ${database.path}.`,
    );
  } catch (error) {
    if (borrowedOwner) {
      retainStateDatabaseClose(database);
    }
    throw error;
  }
  if (borrowedOwner) {
    borrowedOwner.cleanupComplete = true;
    borrowers.delete(database.db);
  }
}

function stateDatabaseHandlesAt(pathname?: string, identity?: DatabasePathIdentity) {
  return [...new Set([...retainedDatabaseHandles.values(), ...cachedDatabases.values()])].filter(
    (database) =>
      pathname === undefined ||
      database.path === pathname ||
      (identity !== undefined && databaseIdentities.get(database.db)?.key === identity.key),
  );
}

function retireOStateDatabaseHandles(
  pathname?: string,
  options?: OStateDatabaseCloseOptions,
  identity?: DatabasePathIdentity,
): boolean {
  const databases = stateDatabaseHandlesAt(pathname, identity);
  const errors: unknown[] = [];
  for (const database of databases) {
    try {
      retireOStateDatabaseHandle(database, true, options);
    } catch (error) {
      errors.push(error);
    }
  }
  throwSqliteLifecycleErrors(errors, "Aurotrone state database cleanup failed.");
  return databases.length > 0;
}

export function closeOStateDatabaseByPath(
  pathname: string,
  options?: OStateDatabaseCloseOptions,
): boolean {
  return retireOStateDatabaseHandles(
    resolveDatabasePath({ path: pathname }),
    options,
    asyncResources.identity(pathname),
  );
}

export function retireOStateDatabaseByPath(pathname: string): boolean {
  const resolvedPath = resolveDatabasePath({ path: pathname });
  const identity = asyncResources.identity(pathname);
  if (
    stateDatabaseHandlesAt(resolvedPath, identity).some(
      (database) => borrowers.get(database.db)?.references.size,
    )
  ) {
    return false;
  }
  return retireOStateDatabaseHandles(resolvedPath, undefined, identity);
}

export function closeOStateDatabase(options?: OStateDatabaseCloseOptions): void {
  retireOStateDatabaseHandles(undefined, options);
}

export const registerOStateDatabaseAsyncResource = asyncResources.register;

export function registerOStatePathAsyncResource(
  admission: Pick<OStateDatabaseReadAdmission, "identity">,
  close: () => Promise<void>,
): () => void {
  return registerOStateDatabaseAsyncResource({
    close(identity) {
      if (
        !identity ||
        identity.key === admission.identity.key ||
        identity.canonicalPath === admission.identity.canonicalPath
      ) {
        return close();
      }
      return Promise.resolve();
    },
  });
}

export const captureOStateDatabaseReadAdmission = asyncResources.capture;

export const captureOStateIntegrityAdmission = asyncResources.integrity;

export function publishOStateDatabaseWorkerAdmission(
  admission: OStateDatabaseReadAdmission,
  preparedIdentity?: DatabasePathIdentity,
  createdIdentity?: DatabasePathIdentity,
): void {
  if (preparedIdentity) {
    admission.assertCurrent();
  }
  asyncResources.publish(admission.databasePath, preparedIdentity, createdIdentity);
  admission.assertCurrent();
  observeSqliteDatabaseAdmissionLocation(admission.databasePath, admission.identity);
}

export function closeOStateDatabaseByPathAsync(
  pathname: string,
  options?: OStateDatabaseCloseOptions,
): Promise<boolean> {
  const resolvedPath = resolveDatabasePath({ path: pathname });
  return asyncResources.close(resolvedPath, async (identity) => {
    await stopOStateDatabaseMaintenance(resolvedPath, identity);
    return retireOStateDatabaseHandles(resolvedPath, options, identity);
  });
}

export function closeOStateDatabaseWorkersByPathAsync(pathname: string): Promise<boolean> {
  return asyncResources.close(resolveDatabasePath({ path: pathname }), () => false);
}

export async function closeOStateDatabaseAsync(
  options?: OStateDatabaseCloseOptions,
): Promise<void> {
  await asyncResources.close(undefined, async () => {
    await stopOStateDatabaseMaintenance();
    return retireOStateDatabaseHandles(undefined, options);
  });
}

export async function joinOStateDatabaseBorrowers(): Promise<void> {
  await Promise.all(
    stateDatabaseHandlesAt().map((database) =>
      joinStateDatabaseBorrowersReleased(borrowers.get(database.db), database.path),
    ),
  );
}

export async function releaseOStateDatabaseCustody(
  finalWrite?: () => Promise<void>,
): Promise<void> {
  await closeOStateDatabaseAsync(finalWrite ? { checkpointMode: "PASSIVE" } : undefined);
  await finalWrite?.();
  retireSqliteDatabaseDescriptorCustody();
}

export function isOStateDatabaseOpen(pathname?: string): boolean {
  if (pathname !== undefined) {
    return cachedDatabases.get(resolveDatabasePath({ path: pathname }))?.db.isOpen === true;
  }
  return Array.from(cachedDatabases.values()).some((database) => database.db.isOpen);
}

export function closeOStateDatabaseForTest(): void {
  closeOStateDatabase();
  terminalOpenLatch.clearAll();
}

export function assertPublishedOStateDatabaseLifecycle(): void {
  if (readGlobalSingleton(STATE_DATABASE_LIFECYCLE_KEY) !== stateDatabaseLifecycle) {
    throw new Error(
      "Aurotrone state database lifecycle is retired; its owners cannot serve the published lifecycle",
    );
  }
}

export const AurotroneStateDatabaseCache = {
  assertOStateDatabaseFreshOpenAllowedAtPath,
  assertOStateDatabaseOpenAllowed,
  clearOStateDatabaseOpenFailure,
  closeOStateDatabase,
  closeOStateDatabaseByPath,
  retireOStateDatabaseByPath,
  closeOStateDatabaseForTest,
  closeOStateDatabaseHandle,
  closeUnpublishedOStateDatabaseHandle,
  closeStaleCachedOStateDatabase,
  evictCachedOStateDatabase,
  evictOStateDatabaseAfterCorruption,
  getCachedOStateDatabase,
  peekOStateDatabaseConnection: (pathname: string): EngineConnection | undefined =>
    cachedDatabases.get(resolveDatabasePath({ path: pathname }))?.db,
  withCachedOStateDatabase,
  getOStateDatabaseRecordedFailure: terminalOpenLatch.peek,
  getOStateDatabaseIfOpenAtPath,
  getKnownOStateDatabaseIdentity: asyncResources.knownIdentity,
  isOStateDatabaseOpen,
  isOStateDatabaseSchemaReady: (database: OStateDatabase): boolean =>
    cachedDatabases.get(database.path) === database && database.db.isOpen,
  publishOStateDatabase,
  recordOStateDatabaseOpenFailure,
  recordOStateDatabaseLifecycleOpenError,
  async reconcileFailedWorkerAdmission(
    admission: OStateDatabaseReadAdmission,
  ): Promise<void> {
    await asyncResources.retireChangedAdmission(admission);
    admission.assertCurrent();
  },
  touchStateDatabase,
};

export async function prepareOStateDatabaseRemoval(
  pathname: string,
  assertOwnerCurrent: () => void,
) {
  const databasePath = resolveDatabasePath({ path: pathname });
  const maintenance = getODatabaseMaintenanceScope();
  if (!maintenance?.ownsSchemaMaintenance) {
    throw new Error("State removal requires the installation's maintenance owner");
  }
  maintenance.assertAdmission();
  const releaseAdmission = asyncResources.holdExclusion(databasePath);
  try {
    await closeOStateDatabaseByPathAsync(databasePath);
    maintenance.assertOwnerCurrent();
    retainSqliteDatabaseRemovalExclusion(databasePath, maintenance);
    maintenance.assertOwnerCurrent();
  } catch (error) {
    releaseAdmission();
    throw error;
  }
  let active = true;
  return {
    assertCurrent() {
      if (!active) {
        throw new Error("State removal admission has been released");
      }
      assertOwnerCurrent();
    },
    release() {
      if (active) {
        active = false;
        releaseAdmission();
      }
    },
  };
}
