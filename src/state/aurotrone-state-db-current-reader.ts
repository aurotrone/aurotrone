import { isPromiseLike } from "@aurotrone/normalization-core/promise-like";
import { requireNativeDatabaseFile } from "../infra/database-engine/physical-facts.js";
import { isPostgresSqlConnection } from "../infra/sql-connection.js";
import {
  SqliteCoordinatorError,
  throwSqliteLifecycleErrors,
} from "../infra/sqlite-lifecycle-errors.js";
import { runSqliteReadOperationSync } from "../infra/sqlite-schema-facts.js";
import { assertTransactionUsable, runSqliteReadSnapshotSync } from "../infra/sqlite-transaction.js";
import { assertExistingDatabaseIdentity } from "../infra/sqlite-worker-identity.js";
import { hasUpdateDoctorMigrationCapture } from "../infra/update-doctor-migration-context.js";
import {
  getODatabaseMaintenanceResourceScope,
  getODatabaseMaintenanceScope,
  isStateDatabaseReadAdmissionInvalidatedError,
} from "./o-state-db-async-lifecycle.js";
import {
  captureOStateDatabaseReadAdmission,
  AurotroneStateDatabaseCache,
  registerOStateDatabaseAsyncResource,
  requireOStateDatabaseIdentity,
  retainOStateDatabaseForIndependentRead,
} from "./o-state-db-cache.js";
import type {
  OStateDatabaseOptions,
  OStateSchemaReadAdmission,
} from "./o-state-db-contract.js";
import { isStatePostgres } from "./o-state-db-engine.js";
import {
  assertStateReadSchema,
  openOStateReadConnection,
  type OStateReadConnection,
} from "./o-state-db-read-connection.js";
import { canReadWarmNativeSourceIndependently } from "./o-state-db-readonly-reuse.js";
import { withCurrentOStateReadScope } from "./o-state-db-readonly.js";
import { admitStateSchemaFacts } from "./o-state-db-schema-version.js";
import { allowsMaintenanceLiveAuthorityReads } from "./o-state-maintenance-context.js";
import type { OStateReadOnlyDatabase } from "./o-state-read.types.js";

type CurrentWarmReadResult<T> = { available: false } | { available: true; value: T };

export function createOStateCurrentWarmReader<T>(
  operation: (database: OStateReadOnlyDatabase) => T,
  options: OStateDatabaseOptions,
  openStateSchemaReadAdmission?: OStateSchemaReadAdmission,
): () => CurrentWarmReadResult<T> {
  let bound:
    | {
        path: string;
        scope: ReturnType<typeof getODatabaseMaintenanceScope>;
        read(): CurrentWarmReadResult<T>;
      }
    | undefined;
  return () => {
    return withCurrentOStateReadScope(options, (pathname) => {
      const scope = getODatabaseMaintenanceScope();
      if (!scope?.ownsSchemaMaintenance || (bound && bound.scope !== scope)) {
        return { available: false };
      }
      if (!isStatePostgres() && hasUpdateDoctorMigrationCapture()) {
        return { available: false };
      }
      if (isStatePostgres()) {
        requireNativeDatabaseFile("postgres", "repair");
      }
      if (bound && bound.path !== pathname) {
        throw new Error("Current shared-state reader cannot change its database before cleanup");
      }
      if (!bound) {
        const native = AurotroneStateDatabaseCache.getCachedOStateDatabase(pathname, {
          readOnly: true,
        });
        const liveSource = allowsMaintenanceLiveAuthorityReads(scope, pathname);
        if (!native?.db.isOpen && !liveSource) {
          return { available: false };
        }
        const sourceScope = native && getODatabaseMaintenanceResourceScope(native.db);
        if (sourceScope && sourceScope !== scope) {
          return { available: false };
        }
        const admission = captureOStateDatabaseReadAdmission(pathname);
        const identity = native ? requireOStateDatabaseIdentity(native) : admission.identity;
        if (
          !identity.key.startsWith("file:") ||
          (native && !canReadWarmNativeSourceIndependently(native, pathname, identity.key))
        ) {
          return { available: false };
        }
        const retained = native
          ? retainOStateDatabaseForIndependentRead(pathname, "cached-read")
          : undefined;
        if (native && !retained) {
          return { available: false };
        }
        let connection: ReturnType<typeof openOStateReadConnection>;
        try {
          connection = openOStateReadConnection(pathname, pathname, identity.key);
        } catch (error) {
          try {
            retained?.release();
          } catch (cleanupError) {
            throwSqliteLifecycleErrors(
              [error, cleanupError],
              "Current shared-state reader open and cleanup failed.",
            );
          }
          throw error;
        }
        let active = true;
        let unregister = () => {};
        const assertCurrent = () => {
          if (!active) {
            throw new Error("Current shared-state reader is closed");
          }
          scope?.assertReadAdmission();
          try {
            admission.assertCurrent();
          } catch (error) {
            if (!isStateDatabaseReadAdmissionInvalidatedError(error)) {
              throw error;
            }
            close();
            return false;
          }
          retained?.assertCurrent();
          assertExistingDatabaseIdentity(pathname, identity.key);
          AurotroneStateDatabaseCache.assertOStateDatabaseFreshOpenAllowedAtPath(
            pathname,
            options.env ?? process.env,
          );
          return true;
        };
        const close = () => {
          if (!active) {
            return;
          }
          if (!connection.close()) {
            throw new Error("Current shared-state reader cleanup is incomplete");
          }
          retained?.release();
          active = false;
          if (bound === reader) {
            bound = undefined;
          }
          unregister();
        };
        const reader = {
          path: pathname,
          scope,
          read(): CurrentWarmReadResult<T> {
            if (!assertCurrent()) {
              return { available: false };
            }
            const result = runOStateCurrentReadConnection(
              connection,
              operation,
              openStateSchemaReadAdmission,
            );
            retained?.observe();
            return { available: true, value: result };
          },
        };
        const resource = {
          async close(closingIdentity?: { key: string; canonicalPath: string }) {
            if (
              !active ||
              (closingIdentity &&
                closingIdentity.key !== identity.key &&
                closingIdentity.canonicalPath !== identity.canonicalPath)
            ) {
              return;
            }
            close();
          },
        };
        unregister = registerOStateDatabaseAsyncResource(resource);
        scope?.own(resource, "shared-resources", () => resource.close());
        bound = reader;
      }
      return bound.read();
    });
  };
}

function runOStateCurrentReadConnection<T>(
  connection: OStateReadConnection,
  operation: (database: OStateReadOnlyDatabase) => T,
  openStateSchemaReadAdmission?: OStateSchemaReadAdmission,
): T {
  const { db, path: pathname } = connection.database;
  let closeAdmission: (() => void) | undefined;
  const errors: unknown[] = [];
  let result!: T;
  try {
    if (isPostgresSqlConnection(db)) {
      requireNativeDatabaseFile("postgres", "repair");
    }
    closeAdmission = openStateSchemaReadAdmission?.(db);
    const context = openStateSchemaReadAdmission ? "doctor-maintenance" : "runtime";
    runSqliteReadOperationSync(db, () => {
      admitStateSchemaFacts(db, pathname, context);
      assertStateReadSchema(db, pathname, undefined, context);
    });
    result = runSqliteReadSnapshotSync(db, () => {
      const value = operation(connection.database);
      if (isPromiseLike(value)) {
        throw new SqliteCoordinatorError("SQLite current-authority read must remain synchronous");
      }
      return value;
    });
  } catch (error) {
    errors.push(error);
  }
  try {
    closeAdmission?.();
  } catch (error) {
    errors.push(error);
  }
  try {
    assertTransactionUsable(db);
  } catch (error) {
    errors.push(error);
  }
  throwSqliteLifecycleErrors(errors, "Current shared-state read and schema cleanup failed.");
  return result;
}
