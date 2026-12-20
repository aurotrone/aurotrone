import type { DatabasePathIdentity } from "../infra/sqlite-worker-identity.js";
import type { SqliteWorkerStateContext } from "../infra/sqlite-worker-state-context.js";
import { runPluginSharedStateWork } from "../plugins/plugin-shared-state-admission.js";
import {
  getOStateDatabaseTerminalFailureAsync,
  recordOStateDatabaseOpenFailure,
  AurotroneStateDatabaseCache,
} from "./o-state-db-cache.js";
import { findOStateDatabaseFailure } from "./o-state-db-failure.js";
import type { ODatabaseMaintenanceScope } from "./o-state-maintenance-context.js";
import type { OStateWorkerContext } from "./o-state-worker-context.types.js";
import type {
  OStateWorkerOperations,
  OStateWorkerOperationOptions as OperationOptions,
} from "./o-state-worker-contract.js";
import { hydrateOStateWorkerError } from "./o-state-worker-error.js";
import {
  retainOStateWorkerLease,
  type OStateWorkerLease,
} from "./o-state-worker-lease.js";
import {
  runWithCapturedWorkerContext,
  runWithOStateWorkerStore,
} from "./o-state-worker-operation.js";
import { getOStateWorkerOwner as owner } from "./o-state-worker-owner.js";
import type { DomainScope } from "./o-state-worker-store.types.js";

export type { OStateWorkerLease } from "./o-state-worker-lease.js";

export function openOStateWorkerCleanupStore(
  databasePath: string,
  context: SqliteWorkerStateContext,
  assertOwned: () => void,
  identity: DatabasePathIdentity,
  maintenanceScope?: ODatabaseMaintenanceScope,
  options?: { waitForAcceptedOperations?: boolean },
) {
  return owner().openCleanup(
    databasePath,
    context,
    assertOwned,
    identity,
    maintenanceScope,
    options?.waitForAcceptedOperations,
  );
}

export async function executeOStateWorker<Key extends keyof OStateWorkerOperations>(
  context: OStateWorkerContext,
  command: { type: Key; input: OStateWorkerOperations[Key]["input"] },
): Promise<OStateWorkerOperations[Key]["output"]> {
  const result = await runOStateWorkerOperation(context, (scope) => scope.execute(command));
  context.admission.assertCurrent();
  return result;
}

export function createOStateWorkerLease(
  context: OStateWorkerContext,
  finalize?: (scope: DomainScope) => Promise<void>,
  onNativeLost?: () => void,
): OStateWorkerLease {
  return retainOStateWorkerLease(
    context,
    {
      open: (captured) => owner().open(captured),
      retainOperation: (store, listener) => owner().retainOperation(store, listener),
    },
    finalize,
    onNativeLost,
  );
}

export function runOStateWorkerOperation<T>(
  context: OStateWorkerContext,
  operation: (scope: DomainScope) => Promise<T>,
  options?: OperationOptions & { existingOnly?: false },
): Promise<T>;
export function runOStateWorkerOperation<T>(
  context: OStateWorkerContext,
  operation: (scope: DomainScope) => Promise<T>,
  options: OperationOptions & { existingOnly: boolean },
): Promise<T | undefined>;
export async function runOStateWorkerOperation<T>(
  context: OStateWorkerContext,
  operation: (scope: DomainScope) => Promise<T>,
  options?: OperationOptions,
): Promise<T | undefined> {
  return runPluginSharedStateWork(() =>
    runWithCapturedWorkerContext(context, async () => {
      try {
        options?.signal?.throwIfAborted();
        context.admission.assertCurrent();
        options?.assertCurrent?.();
        const failure = await getOStateDatabaseTerminalFailureAsync(
          context,
          options?.signal,
        );
        if (failure) {
          throw failure;
        }
        context.admission.assertCurrent();
        options?.assertCurrent?.();
        const store = await owner().open(context, options);
        if (!store) {
          options?.signal?.throwIfAborted();
          context.admission.assertCurrent();
          if (options?.existingOnly) {
            return undefined;
          }
          throw new Error("Canonical shared-state worker did not open its database");
        }
        const releaseOperation = owner().retainOperation(store);
        try {
          options?.signal?.throwIfAborted();
          context.admission.assertCurrent();
          options?.assertCurrent?.();
          return await runWithOStateWorkerStore(
            store,
            context,
            operation,
            options?.assertCurrent,
            options?.createAdmission,
            options?.signal,
          );
        } finally {
          void releaseOperation();
        }
      } catch (error) {
        const hydrated = hydrateOStateWorkerError(error);
        const failure = findOStateDatabaseFailure(hydrated, context.admission.databasePath);
        if (
          failure &&
          !AurotroneStateDatabaseCache.getOStateDatabaseRecordedFailure(
            context.admission.databasePath,
          )
        ) {
          try {
            context.admission.assertCurrent();
          } catch {
            throw hydrated;
          }
          recordOStateDatabaseOpenFailure(context.admission.databasePath, failure);
        }
        throw hydrated;
      }
    }),
  );
}
