import { hostname } from "node:os";
import { isDeepStrictEqual } from "node:util";
import { isRecord } from "@aurotrone/normalization-core/record-coerce";
import { readGatewayLockProcessNamespace } from "../infra/gateway-lock-payload.js";
import { isPostgresSqlConnection, type EngineConnection } from "../infra/sql-connection.js";
import { stageSqliteTransactionState } from "../infra/sqlite-post-commit.js";
import {
  SQLITE_WORKER_ADMISSION_DEADLINE_MS,
  type SqliteWorkerCommand,
} from "../infra/sqlite-worker-contract.js";
import { assertExistingDatabaseIdentity } from "../infra/sqlite-worker-identity.js";
import {
  requestSqliteWorkerOperationAdmission,
  takeSqliteWorkerOperationAdmissionAttachment,
} from "../infra/sqlite-worker-operation-admission.js";
import { getSqliteWorkerStateContext } from "../infra/sqlite-worker-state-context.js";
import { getFileLockProcessStartTime } from "../shared/pid-alive.js";
import {
  AUROTRONE_SQLITE_BUSY_TIMEOUT_MS,
  type OStateDatabase,
} from "./o-state-db-contract.js";
import type { OStateLeaseLifecycleOperations } from "./o-state-lease-context.js";
import {
  createOStateLeaseLostError,
  OStateLeaseError,
} from "./o-state-lease-error.js";
import { leaseHeartbeatState } from "./o-state-lease-heartbeat-shared.js";
import {
  verifyOStateLeaseOwnership,
  withLeaseWriteTransaction,
} from "./o-state-lease-storage.js";
import {
  acquireOStateLeaseInTransaction,
  reclaimDeadOStateLeaseInTransaction,
  releaseOStateLeaseInTransaction,
  renewOStateLeaseInTransaction,
  readOStateLeaseLoss,
} from "./o-state-lease-store.js";
import type { OStateLeaseIdentity } from "./o-state-lease.types.js";

function takeLeaseExpiryObservation(identity: OStateLeaseIdentity): BigInt64Array {
  const attachment = takeSqliteWorkerOperationAdmissionAttachment();
  if (
    !isRecord(attachment) ||
    attachment.kind !== "state-lease-expiry" ||
    !isDeepStrictEqual(attachment.identity, identity) ||
    !(attachment.observation instanceof SharedArrayBuffer) ||
    attachment.observation.byteLength !==
      (leaseHeartbeatState.ownerFence + 1) * BigInt64Array.BYTES_PER_ELEMENT
  ) {
    throw new Error("State lease worker requires its original expiry observation attachment");
  }
  return new BigInt64Array(attachment.observation);
}

function publishLeaseExpiryObservation(shared: BigInt64Array, expiresAt: bigint): void {
  if (Atomics.load(shared, leaseHeartbeatState.status) === leaseHeartbeatState.starting) {
    Atomics.store(shared, leaseHeartbeatState.expiresAt, expiresAt);
  }
}

function stageLeaseExpiryObservation(
  db: EngineConnection,
  shared: BigInt64Array,
  expiresAt: number | undefined,
): void {
  const value = BigInt(expiresAt ?? 0);
  if (
    !stageSqliteTransactionState(db, {
      commit() {
        publishLeaseExpiryObservation(shared, value);
      },
    })
  ) {
    throw new Error("State lease expiry observation requires a coordinated transaction");
  }
}

function readOwnedLeaseExpiry(
  database: EngineConnection,
  identity: OStateLeaseIdentity,
): number {
  return verifyOStateLeaseOwnership({
    ...identity,
    leaseLabel: "state lease",
    transaction: database,
  });
}

function assertOStateLeaseWorkerOwned(
  database: EngineConnection,
  identity: OStateLeaseIdentity,
  purpose: "write" | "verify" | "renew" = "write",
  stage: "transaction" | "commit" = "transaction",
  domainFacts?: unknown,
): number {
  const expiresAt = readOwnedLeaseExpiry(database, identity);
  requestSqliteWorkerOperationAdmission({
    stage,
    ...(purpose === "renew" && !isPostgresSqlConnection(database)
      ? { deadlineMs: SQLITE_WORKER_ADMISSION_DEADLINE_MS }
      : {}),
    facts: {
      kind: purpose === "write" ? "state-lease" : `state-lease-${purpose}`,
      identity,
      expiresAt,
      ...(domainFacts === undefined ? {} : { domainFacts }),
    },
  });
  return readOwnedLeaseExpiry(database, identity);
}

export function assertOStateLeaseWorkerOwnedInTransaction(
  database: EngineConnection,
  identity: OStateLeaseIdentity,
  purpose: "write" | "verify" | "renew" = "write",
  stage: "transaction" | "commit" = "transaction",
  domainFacts?: unknown,
): number {
  if (!database.isTransaction) {
    throw new Error("State lease worker ownership requires an active transaction");
  }
  return assertOStateLeaseWorkerOwned(database, identity, purpose, stage, domainFacts);
}

export function assertOStateLeasesWorkerOwnedInTransaction(
  database: EngineConnection,
  identities: readonly OStateLeaseIdentity[],
  stage: "transaction" | "commit" = "transaction",
): void {
  if (!database.isTransaction) {
    throw new Error("State lease worker ownership requires an active transaction");
  }
  const keys = new Set(identities.map(({ scope, key }) => JSON.stringify([scope, key])));
  if (identities.length === 0 || keys.size !== identities.length) {
    throw new Error("State lease worker transaction requires distinct live leases");
  }
  const leases = identities.map((identity) => ({
    identity,
    expiresAt: readOwnedLeaseExpiry(database, identity),
  }));
  requestSqliteWorkerOperationAdmission({ stage, facts: { kind: "state-leases", leases } });
  for (const identity of identities) {
    readOwnedLeaseExpiry(database, identity);
  }
}

export function acquireOStateLeaseInWorker(
  input: OStateLeaseLifecycleOperations["stateLease.acquire"]["input"],
  databasePath: string,
  open: () => OStateDatabase,
) {
  const { identity, leaseMs, operationLabel, schemaPolicy } = input;
  const shared = input.observeExpiry ? takeLeaseExpiryObservation(identity) : undefined;
  const payloadJson = input.processBound
    ? JSON.stringify({
        owner: {
          pid: process.pid,
          host: hostname(),
          startedAt: getFileLockProcessStartTime(
            process.pid,
            getSqliteWorkerStateContext().environment,
          ),
          processNamespace: readGatewayLockProcessNamespace(),
        },
      })
    : null;
  try {
    return withLeaseWriteTransaction(
      {
        scope: "shared",
        schemaPolicy,
        options: {
          ...(schemaPolicy === "existing" ? {} : { database: open() }),
          path: databasePath,
          env: getSqliteWorkerStateContext().environment,
        },
      },
      operationLabel === "state.lease" ? "state.lease.acquire" : operationLabel,
      (db) => {
        const facts = { kind: "state-lease-acquire", identity };
        requestSqliteWorkerOperationAdmission({ stage: "transaction", facts });
        reclaimDeadOStateLeaseInTransaction(db, identity);
        const result = acquireOStateLeaseInTransaction(db, identity, leaseMs, payloadJson);
        requestSqliteWorkerOperationAdmission({ stage: "commit", facts });
        if (shared && result.kind === "acquired") {
          stageLeaseExpiryObservation(db, shared, result.expiresAt);
        }
        return result;
      },
      AUROTRONE_SQLITE_BUSY_TIMEOUT_MS,
    );
  } catch (cause) {
    throw new OStateLeaseError("State lease acquisition could not complete", {
      code: "AUROTRONE_STATE_LEASE_STORAGE_FAILED",
      cause,
    });
  }
}

export function executeOStateLeaseCommand(
  command: SqliteWorkerCommand<Omit<OStateLeaseLifecycleOperations, "stateLease.acquire">>,
  database: OStateDatabase,
): number | void {
  if (command.type === "stateLease.verify") {
    const shared = takeLeaseExpiryObservation(command.input.identity);
    const expiresAt = assertOStateLeaseWorkerOwned(
      database.db,
      command.input.identity,
      "verify",
    );
    publishLeaseExpiryObservation(shared, BigInt(expiresAt));
    return expiresAt;
  }
  const singleStatement =
    command.type === "stateLease.release" && !isPostgresSqlConnection(database.db);
  const shared =
    command.type === "stateLease.renew"
      ? takeLeaseExpiryObservation(command.input.identity)
      : undefined;
  return withLeaseWriteTransaction(
    {
      scope: "shared",
      options: { database, path: database.path, env: getSqliteWorkerStateContext().environment },
    },
    command.input.operationLabel !== "state.lease"
      ? command.input.operationLabel
      : command.type === "stateLease.renew"
        ? "state.lease.renew"
        : "state.lease.release",
    (db) => {
      if (command.type === "stateLease.renew") {
        assertOStateLeaseWorkerOwnedInTransaction(db, command.input.identity, "renew");
        const expiresAt = renewOStateLeaseInTransaction(
          db,
          command.input.identity,
          command.input.leaseMs,
        );
        if (expiresAt === undefined) {
          throw createOStateLeaseLostError(
            command.input.identity,
            undefined,
            readOStateLeaseLoss(db, command.input.identity),
          );
        }
        assertOStateLeaseWorkerOwnedInTransaction(
          db,
          command.input.identity,
          "renew",
          "commit",
        );
        if (shared) {
          stageLeaseExpiryObservation(db, shared, expiresAt);
        }
        return expiresAt;
      }
      const facts = { kind: "state-lease-release", identity: command.input.identity };
      requestSqliteWorkerOperationAdmission({
        stage: singleStatement ? "commit" : "transaction",
        facts,
      });
      assertExistingDatabaseIdentity(database.path, command.input.databaseIdentity);
      releaseOStateLeaseInTransaction(db, command.input.identity);
      if (!singleStatement) {
        requestSqliteWorkerOperationAdmission({ stage: "commit", facts });
        assertExistingDatabaseIdentity(database.path, command.input.databaseIdentity);
      }
      return undefined;
    },
    0,
    singleStatement ? true : undefined,
  );
}
