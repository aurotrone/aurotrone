import { throwSqliteLifecycleErrors } from "../infra/sqlite-lifecycle-errors.js";
import {
  createSqliteWorkerWriteAdmission,
  runSqliteWorkerStoreOperation,
  type SqliteWorkerStore,
} from "../infra/sqlite-worker-store.js";
import { openOStateDatabase } from "./o-state-db.js";
import type {
  OStateLeaseLifecycleOperations,
  OStateLeasePreparedCommand,
} from "./o-state-lease-context.js";
import { OStateLeaseError } from "./o-state-lease-error.js";
import { leaseHeartbeatState } from "./o-state-lease-heartbeat-shared.js";
import { startOStateLeaseTimer } from "./o-state-lease-heartbeat.js";
import {
  resolveLeaseDatabasePath,
  type OStateLeaseDatabase,
  type OStateLeaseNativeSource,
} from "./o-state-lease-storage.js";
import type {
  createOStateLeaseWorkerOwner,
  WorkerLeaseScope,
} from "./o-state-lease-worker-owner.js";
import type {
  OStateLeaseAcquisition,
  OStateLeaseIdentity,
} from "./o-state-lease.types.js";
import { captureOStateWorkerContext } from "./o-state-worker-context.js";
import type { OStateWorkerContext } from "./o-state-worker-context.types.js";

export function loadOStateLeaseWorkerStore() {
  return import("./o-state-worker-store.js");
}

export async function acquireLease(
  database: OStateLeaseDatabase,
  input: {
    identity: OStateLeaseIdentity;
    leaseMs: number;
    operationLabel: string;
    processBound?: boolean;
    prepareCommand?: OStateLeasePreparedCommand;
  },
  assertCurrent: () => void,
  signal?: AbortSignal,
  captureSource?: (source: OStateLeaseNativeSource) => void,
) {
  if (database.options?.readOnly) {
    throw new Error("State lease acquisition requires writable storage");
  }
  if (database.schemaPolicy === "existing" && database.options?.database) {
    throw new Error("Existing-state writes require their own tracked writable connection.");
  }
  const opened =
    database.schemaPolicy === "existing" ? undefined : openOStateDatabase(database.options);
  const context = captureOStateWorkerContext({
    ...database.options,
    path: opened?.path ?? resolveLeaseDatabasePath(database),
  });
  const sourceIdentity = Object.freeze({ ...context.admission.identity });
  const assertAdmission = () => {
    context.admission.assertCurrent();
    assertCurrent();
    if (opened?.db.isTransaction) {
      throw new OStateLeaseError("State lease acquisition requires no active transaction", {
        code: "AUROTRONE_STATE_LEASE_INVALID_INPUT",
      });
    }
  };
  const { runOStateWorkerOperation } = await loadOStateLeaseWorkerStore();
  assertAdmission();
  const result = await runOStateWorkerOperation(
    context,
    (scope) =>
      scope.execute(
        {
          type: "stateLease.acquire",
          input: { ...input, schemaPolicy: database.schemaPolicy },
        },
        { signal },
      ),
    {
      signal,
      existingOnly: database.schemaPolicy === "existing",
      assertCurrent: assertAdmission,
      createAdmission: createSqliteWorkerWriteAdmission(assertAdmission, [
        context.admission.databasePath,
      ]),
    },
  );
  if (!result) {
    throw new Error("State lease acquisition requires an existing database");
  }
  if (result.kind === "acquired") {
    assertAdmission();
    captureSource?.({ context, identity: sourceIdentity, database: opened });
  }
  return result;
}

type LeaseWorkerOwner = ReturnType<typeof createOStateLeaseWorkerOwner>;
type LeaseWorkerOperation<T> = (
  scope: Pick<SqliteWorkerStore<OStateLeaseLifecycleOperations>, "execute">,
  identity: OStateLeaseIdentity,
) => Promise<T>;

export async function prepareOStateLeaseStorageRuntime(): Promise<void> {
  await Promise.all([
    loadOStateLeaseWorkerStore(),
    import("../infra/sqlite-worker-identity.js"),
  ]);
}

function admittedWorkerOperation<T>(
  context: OStateWorkerContext,
  operation: LeaseWorkerOperation<T>,
  signal?: AbortSignal,
) {
  return async (admission: WorkerLeaseScope): Promise<T> => {
    const { runOStateWorkerOperation } = await loadOStateLeaseWorkerStore();
    return runOStateWorkerOperation(
      context,
      (scope) => operation(scope, admission.identity),
      {
        signal,
        assertCurrent: admission.assertCurrent,
        createAdmission: admission.createAdmission,
      },
    );
  };
}

export function createOStateLeaseWorkerStorage(
  context: OStateWorkerContext,
  processBound = false,
  prepareCommand?: OStateLeasePreparedCommand,
) {
  const storage = {
    path: context.admission.databasePath,
    assertCurrent() {
      context.maintenanceScope?.assertAdmission();
      context.admission.assertCurrent();
    },
    async withRetainedStartup<T>(
      operation: (startupContext: OStateWorkerContext) => Promise<T>,
      assertCurrent: () => void,
    ): Promise<T> {
      assertCurrent();
      const { runOStateWorkerOperation } = await loadOStateLeaseWorkerStore();
      return runOStateWorkerOperation(context, () => operation(context), { assertCurrent });
    },
    acquire(
      owner: LeaseWorkerOwner,
      leaseMs: number,
      operationLabel: string,
      signal?: AbortSignal,
      observeExpiry = false,
    ): Promise<OStateLeaseAcquisition> {
      return owner.runLifecycle(
        "acquire",
        admittedWorkerOperation(
          context,
          (scope, identity) =>
            scope.execute(
              {
                type: "stateLease.acquire",
                input: {
                  identity,
                  leaseMs,
                  operationLabel,
                  processBound,
                  ...(prepareCommand ? { prepareCommand } : {}),
                  ...(observeExpiry ? { observeExpiry: true as const } : {}),
                },
              },
              { signal },
            ),
          signal,
        ),
      );
    },
    verify(owner: LeaseWorkerOwner, signal?: AbortSignal): Promise<number> {
      return owner.runLifecycle(
        "verify",
        admittedWorkerOperation(context, (scope, identity) =>
          scope.execute({ type: "stateLease.verify", input: { identity } }, { signal }),
        ),
      );
    },
    renew(
      owner: LeaseWorkerOwner,
      leaseMs: number,
      operationLabel: string,
      signal?: AbortSignal,
    ): Promise<number> {
      return owner.runLifecycle(
        "renew",
        admittedWorkerOperation(context, (scope, identity) =>
          scope.execute(
            {
              type: "stateLease.renew",
              input: { identity, leaseMs, operationLabel },
            },
            { signal },
          ),
        ),
      );
    },
    startTimer(
      owner: LeaseWorkerOwner,
      params: {
        identity: { scope: string; key: string };
        observation: BigInt64Array<SharedArrayBuffer>;
        leaseMs: number;
        heartbeatMs: number;
        operationLabel: string;
        signal: AbortSignal;
        onLost(error: unknown): void;
      },
    ): ReturnType<typeof startOStateLeaseTimer> & {
      verify(): Promise<number>;
      renew(): Promise<number>;
    } {
      const renew = () =>
        storage.renew(owner, params.leaseMs, params.operationLabel, params.signal);
      const timer = startOStateLeaseTimer({
        identity: params.identity,
        observation: params.observation,
        leaseMs: params.leaseMs,
        heartbeatMs: params.heartbeatMs,
        renew,
        onRenewError(error) {
          try {
            owner.rethrowIfUncertain(error, undefined);
          } catch (uncertainty) {
            params.onLost(uncertainty);
            return;
          }
          if (
            (error instanceof OStateLeaseError &&
              error.code === "AUROTRONE_STATE_LEASE_LOST") ||
            Number(Atomics.load(params.observation, leaseHeartbeatState.expiresAt)) <= Date.now()
          ) {
            params.onLost(error);
          }
        },
        onLost: (error) => params.onLost(error),
      });
      return {
        ...timer,
        verify: () => storage.verify(owner, params.signal),
        renew,
      };
    },
    release(owner: LeaseWorkerOwner, operationLabel: string): Promise<void> {
      return owner.runLifecycle("release", async (admission) => {
        const { openOStateWorkerCleanupStore } = await loadOStateLeaseWorkerStore();
        const expectedIdentity = context.admission.identity;
        admission.assertCurrent();
        const cleanupContext = {
          environment: context.environment,
          existingSchemaPath: context.existingSchemaPath,
          stateIntegrity: context.stateIntegrity,
        };
        const store = await openOStateWorkerCleanupStore(
          storage.path,
          cleanupContext,
          admission.assertCurrent,
          expectedIdentity,
          context.maintenanceScope,
        );
        if (!store) {
          throw new Error("State lease cleanup lost its original database");
        }
        const errors: unknown[] = [];
        try {
          await runSqliteWorkerStoreOperation(
            store,
            (scope) =>
              scope.execute({
                type: "stateLease.release",
                input: {
                  identity: admission.identity,
                  operationLabel,
                  databaseIdentity: expectedIdentity.key,
                },
              }),
            cleanupContext,
            admission.assertCurrent,
            admission.createAdmission,
          );
        } catch (error) {
          errors.push(error);
        }
        try {
          await store.close();
        } catch (error) {
          errors.push(error);
        }
        throwSqliteLifecycleErrors(errors, "State lease release and worker close failed");
      });
    },
  };
  return storage;
}
