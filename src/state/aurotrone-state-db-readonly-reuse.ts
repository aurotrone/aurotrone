import { isPromiseLike } from "@aurotrone/normalization-core/promise-like";
import { SqliteCoordinatorError } from "../infra/sqlite-lifecycle-errors.js";
import { runSqliteReadOperationSync } from "../infra/sqlite-schema-facts.js";
import { assertExistingDatabaseIdentity } from "../infra/sqlite-worker-identity.js";
import {
  getODatabaseMaintenanceScope,
  observeODatabaseMaintenanceResource,
  type ODatabaseMaintenanceScope,
} from "./o-state-db-async-lifecycle.js";
import {
  captureOStateDatabaseReadAdmission,
  AurotroneStateDatabaseCache,
  registerOStatePathAsyncResource,
  requireOStateDatabaseIdentity,
} from "./o-state-db-cache.js";
import type { OStateDatabase } from "./o-state-db-contract.js";
import {
  assertStateReadSchema,
  openOStateReadOnlyLocation,
} from "./o-state-db-read-connection.js";
import { isManagedStateTransaction } from "./o-state-db-transaction.js";
import { allowsMaintenanceLiveAuthorityReads } from "./o-state-maintenance-context.js";
import type { OStateReadOnlyDatabase } from "./o-state-read.types.js";

export type ReusedOStateReadOnlyDatabase<T> = { reused: false } | { reused: true; value: T };

const maintenanceReaders = new WeakMap<
  ODatabaseMaintenanceScope,
  Map<string, { read: <T>(operation: (db: OStateReadOnlyDatabase) => T) => T }>
>();

export function withMaintenanceOStateDatabaseReadOnly<T>(
  operation: (database: OStateReadOnlyDatabase) => T,
  pathname: string,
): ReusedOStateReadOnlyDatabase<T> {
  const scope = getODatabaseMaintenanceScope();
  if (!scope || !allowsMaintenanceLiveAuthorityReads(scope, pathname)) {
    return { reused: false };
  }
  scope.assertReadAdmission();
  let readers = maintenanceReaders.get(scope);
  if (!readers) {
    readers = new Map();
    maintenanceReaders.set(scope, readers);
  }
  let reader = readers.get(pathname);
  if (!reader) {
    const admission = captureOStateDatabaseReadAdmission(pathname);
    assertExistingDatabaseIdentity(pathname, admission.identity.key, admission.identity.birthtime);
    const connection = openOStateReadOnlyLocation(pathname, pathname);
    let closed = false;
    const close = () => {
      if (closed) {
        return;
      }
      if (!connection.close()) {
        throw new Error("Maintenance authority reader cleanup is incomplete");
      }
      closed = true;
      readers.delete(pathname);
      unregister();
    };
    const unregister = registerOStatePathAsyncResource(admission, async () => {
      close();
    });
    scope.own(connection, "shared-handles", close);
    reader = {
      read(readOperation) {
        admission.assertCurrent();
        assertExistingDatabaseIdentity(
          pathname,
          admission.identity.key,
          admission.identity.birthtime,
        );
        const value = runSqliteReadOperationSync(connection.database.db, () => {
          assertStateReadSchema(connection.database.db, pathname);
          return readOperation(connection.database);
        });
        if (isPromiseLike(value)) {
          throw new SqliteCoordinatorError(
            "SQLite maintenance authority read must remain synchronous",
          );
        }
        return value;
      },
    };
    readers.set(pathname, reader);
  }
  return { reused: true, value: reader.read(operation) };
}

export function withCachedOStateDatabaseReadOnly<T>(
  operation: (database: OStateReadOnlyDatabase) => T,
  pathname: string,
  currentAuthority: boolean,
): ReusedOStateReadOnlyDatabase<T> {
  return (
    AurotroneStateDatabaseCache.withCachedOStateDatabase(
      pathname,
      { readOnly: true },
      (opened): ReusedOStateReadOnlyDatabase<T> => {
        if (!opened.db.isOpen) {
          return { reused: false };
        }
        const ownedTransaction = currentAuthority && isManagedStateTransaction(opened.db);
        if (opened.db.isTransaction && !ownedTransaction) {
          return { reused: false };
        }
        try {
          assertStateReadSchema(opened.db, pathname);
          observeODatabaseMaintenanceResource(opened.db);
          const value = operation(opened);
          if (ownedTransaction && isPromiseLike(value)) {
            throw new SqliteCoordinatorError(
              "SQLite current-authority read must remain synchronous",
            );
          }
          return { reused: true, value };
        } catch (error) {
          AurotroneStateDatabaseCache.evictOStateDatabaseAfterCorruption(opened, error);
          throw error;
        }
      },
    ) ?? { reused: false }
  );
}

export function canReadWarmNativeSourceIndependently(
  database: OStateDatabase,
  pathname: string,
  admittedIdentity: string,
): boolean {
  const identity = requireOStateDatabaseIdentity(database);
  if (identity.key !== admittedIdentity) {
    return false;
  }
  try {
    assertExistingDatabaseIdentity(pathname, identity.key);
    return true;
  } catch {
    return false;
  }
}
