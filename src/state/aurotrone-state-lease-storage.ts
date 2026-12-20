import { setTimeout as sleep } from "node:timers/promises";
import { computeBackoff } from "../infra/backoff.js";
import { withEngineStoreAdmission } from "../infra/database-engine/admission-scope.js";
import { isStateDatabaseMaintenanceContention } from "../infra/gateway-state-owner-record.js";
import { captureStateDatabaseAccess } from "../infra/gateway-state-owner.js";
import { isPostgresSqlConnection, type EngineConnection } from "../infra/sql-connection.js";
import { prepareSqliteDatabaseScopedWriteRevisionForPath } from "../infra/sqlite-database-admission.js";
import { isSqliteLockError } from "../infra/sqlite-error-diagnostics.js";
import { extractSqliteTableSchema } from "../infra/sqlite-schema-sql.js";
import type { SqliteTransactionOptions } from "../infra/sqlite-transaction.js";
import type { DatabasePathIdentity } from "../infra/sqlite-worker-identity.js";
import { retainOStateDatabaseForIdle } from "./o-state-db-cache.js";
import {
  AUROTRONE_SQLITE_BUSY_TIMEOUT_MS,
  type OStateDatabase,
} from "./o-state-db-contract.js";
import { isStatePostgres } from "./o-state-db-engine.js";
import { runExistingOStateWriteTransaction } from "./o-state-db-existing-write.js";
import { withOStateDatabaseReadOnly } from "./o-state-db-readonly.js";
import {
  openOStateDatabase,
  runOStateWriteTransaction,
  runWithOStateBusyTimeout,
  type OStateDatabaseOptions,
} from "./o-state-db.js";
import { resolveDatabasePath } from "./o-state-db.paths.js";
import {
  createOStateLeaseLostError,
  toOStateLeaseVerificationError,
} from "./o-state-lease-error.js";
import {
  LEASE_CONTENTION_RETRY_MS,
  LEASE_CONTENTION_RETRY_TIMEOUT_MS,
} from "./o-state-lease-heartbeat-shared.js";
import {
  readOStateLeaseExpiry,
  readOStateLeaseLoss,
  releaseOStateLeaseInTransaction,
  renewOStateLeaseInTransaction,
  stateLeaseWriteScope,
} from "./o-state-lease-store.js";
import type { OStateLeaseIdentity } from "./o-state-lease.types.js";
import { getODatabaseMaintenanceScope } from "./o-state-maintenance-context.js";
import { AUROTRONE_STATE_SCHEMA_SQL } from "./o-state-schema.js";
import type { OStateWorkerContext } from "./o-state-worker-context.types.js";

export type OStateLeaseNativeSource = {
  context: OStateWorkerContext;
  identity: DatabasePathIdentity;
  database?: OStateDatabase;
};

export type OStateLeaseDatabase = {
  scope: "shared";
  options?: OStateDatabaseOptions;
  schemaPolicy?: "existing";
};
const leaseSchema = ["schema_meta", "state_leases"]
  .map((table) =>
    extractSqliteTableSchema(AUROTRONE_STATE_SCHEMA_SQL, table, {
      endMarker: ") STRICT;",
      errorMessage: "Existing lease schema is unavailable.",
    }),
  )
  .join("\n");

export function prepareLeaseDatabase(database: OStateLeaseDatabase): void {
  if (database.schemaPolicy !== "existing") {
    runWithOStateBusyTimeout(() => undefined, database.options ?? {}, 0);
  }
}

export function resolveLeaseDatabasePath(database: OStateLeaseDatabase): string {
  return database.schemaPolicy === "existing"
    ? resolveDatabasePath(database.options)
    : openOStateDatabase(database.options).path;
}
function readLeaseDatabase<T>(
  database: OStateLeaseDatabase,
  operation: (db: EngineConnection) => T,
): T {
  return database.schemaPolicy === "existing"
    ? withOStateDatabaseReadOnly(({ db }) => operation(db), database.options)
    : operation(openOStateDatabase(database.options).db);
}

export function withLeaseWriteTransaction<T>(
  database: OStateLeaseDatabase,
  operationLabel: string,
  operation: (db: EngineConnection) => T,
  busyTimeoutMs = 0,
  singleStatement?: true,
): T {
  const transactionOptions = {
    operationLabel,
    busyTimeoutMs,
    beginLockFailureReporting: busyTimeoutMs === 0 ? "suppress" : undefined,
  } satisfies SqliteTransactionOptions;
  if (database.schemaPolicy === "existing") {
    return runExistingOStateWriteTransaction(
      ({ db }) => operation(db),
      database.options ?? {},
      { ...transactionOptions, schemaSql: leaseSchema },
    );
  }
  return withEngineStoreAdmission(() => {
    const stateDatabase = database.options?.database ?? openOStateDatabase(database.options);
    return runOStateWriteTransaction(
      ({ db }) => operation(db),
      { ...database.options, database: stateDatabase },
      {
        ...transactionOptions,
        singleStatement:
          singleStatement && !isPostgresSqlConnection(stateDatabase.db) ? true : undefined,
      },
    );
  });
}

export const STATE_LEASE_WRITE_BACKOFF = {
  initialMs: LEASE_CONTENTION_RETRY_MS,
  maxMs: 250,
  factor: 1.5,
  jitter: 0.25,
} as const;

export type OStateLeaseOwnerIdentity = OStateLeaseIdentity &
  Parameters<typeof createOStateLeaseLostError>[0] & { leaseLabel: string };

export function createOStateLeaseLostErrorFromDatabase(
  identity: OStateLeaseOwnerIdentity,
  database: OStateLeaseDatabase,
  cause?: unknown,
) {
  let loss;
  try {
    loss = readLeaseDatabase(database, (db) => readOStateLeaseLoss(db, identity));
  } catch {}
  return createOStateLeaseLostError(identity, cause, loss);
}

export function renewOStateLease(
  params: OStateLeaseOwnerIdentity & {
    database: OStateLeaseDatabase;
    operationLabel: string;
    leaseMs: number;
  },
): number {
  return withLeaseWriteTransaction(
    params.database,
    params.operationLabel === "state.lease" ? "state.lease.renew" : params.operationLabel,
    (db) => {
      const expiresAt = renewOStateLeaseInTransaction(db, params, params.leaseMs);
      if (expiresAt === undefined) {
        throw createOStateLeaseLostError(
          params,
          undefined,
          readOStateLeaseLoss(db, params),
        );
      }
      return expiresAt;
    },
  );
}

export function renewOStateLeaseForHandoff(
  params: Parameters<typeof renewOStateLease>[0],
): number {
  try {
    return renewOStateLease(params);
  } catch (error) {
    if (!isSqliteLockError(error)) {
      throw error;
    }
    return verifyOStateLeaseOwnership(params);
  }
}

function assertOStateLeaseOwnedInDatabase(
  database: EngineConnection,
  params: OStateLeaseOwnerIdentity,
): number {
  const expiresAt = readOStateLeaseExpiry(database, params);
  if (expiresAt === undefined) {
    throw createOStateLeaseLostError(
      params,
      undefined,
      readOStateLeaseLoss(database, params),
    );
  }
  return expiresAt;
}

export function verifyOStateLeaseOwnership(
  params: OStateLeaseOwnerIdentity & {
    database?: OStateLeaseDatabase;
    transaction?: EngineConnection;
  },
): number {
  try {
    if (params.transaction) {
      return assertOStateLeaseOwnedInDatabase(params.transaction, params);
    }
    const database = params.database;
    if (!database) {
      throw new Error("state lease ownership check requires a database");
    }
    const read = () =>
      readLeaseDatabase(database, (db) => assertOStateLeaseOwnedInDatabase(db, params));
    const maintenance = getODatabaseMaintenanceScope();
    if (isStatePostgres() && maintenance?.ownsSchemaMaintenance) {
      maintenance.assertAdmission();
    }
    return withEngineStoreAdmission(read);
  } catch (error) {
    throw toOStateLeaseVerificationError(params, error);
  }
}

export async function prepareOStateLeaseVerification(
  native: OStateLeaseNativeSource | undefined,
  identity: OStateLeaseOwnerIdentity,
) {
  const opened = native?.database;
  if (!native || !opened || native.context.maintenanceScope || isPostgresSqlConnection(opened.db)) {
    return undefined;
  }
  const database = opened.db;
  const releaseIdle = retainOStateDatabaseForIdle(opened);
  let retained = false;
  try {
    const source = native.context;
    const access = await captureStateDatabaseAccess(source.admission.databasePath);
    const owner = access.processOwner;
    if (owner?.role !== "gateway") {
      return undefined;
    }
    const assertAccess = await access.prepareAccess();
    const revision = prepareSqliteDatabaseScopedWriteRevisionForPath(
      source.admission.databasePath,
      [stateLeaseWriteScope(identity)],
    );
    if (!revision) {
      return undefined;
    }
    let epoch: number | undefined;
    let expiresAt = 0;
    retained = true;
    return {
      verify() {
        source.admission.assertCurrent();
        owner.assertCurrent();
        assertAccess();
        const before = !database.isOpen || database.isTransaction ? undefined : revision.read();
        if (before !== undefined && before === epoch && Date.now() < expiresAt) {
          return;
        }
        epoch = undefined;
        const verifiedExpiry = verifyOStateLeaseOwnership({
          ...identity,
          transaction: database,
        });
        if (before !== undefined && before === revision.read()) {
          epoch = before;
          expiresAt = verifiedExpiry;
        }
      },
      release() {
        try {
          revision.release();
        } finally {
          releaseIdle();
        }
      },
    };
  } finally {
    if (!retained) {
      releaseIdle();
    }
  }
}

export function releaseOStateLease(
  params: OStateLeaseOwnerIdentity & {
    database: OStateLeaseDatabase;
    operationLabel: string;
  },
): void {
  withLeaseWriteTransaction(
    params.database,
    params.operationLabel === "state.lease" ? "state.lease.release" : params.operationLabel,
    (db) => releaseOStateLeaseInTransaction(db, params),
    0,
    true,
  );
}

export async function releaseOStateLeaseBestEffort(
  params: Parameters<typeof releaseOStateLease>[0],
  execute?: () => Promise<void>,
): Promise<void> {
  const startedAt = performance.now();
  let attempt = 0;
  while (true) {
    try {
      if (execute) {
        await execute();
      } else {
        releaseOStateLease(params);
      }
      return;
    } catch (error) {
      const now = performance.now();
      const lockContention = isSqliteLockError(error);
      const deadline =
        startedAt +
        (lockContention ? AUROTRONE_SQLITE_BUSY_TIMEOUT_MS : LEASE_CONTENTION_RETRY_TIMEOUT_MS);
      if ((!lockContention && !isStateDatabaseMaintenanceContention(error)) || now >= deadline) {
        if (execute || isStateDatabaseMaintenanceContention(error)) {
          throw error;
        }
        return;
      }
      attempt += 1;
      await sleep(Math.min(deadline - now, computeBackoff(STATE_LEASE_WRITE_BACKOFF, attempt)));
    }
  }
}
