import type { OStateWorkerLeaseContext } from "./o-state-lease-context.js";
import {
  withOStateLeaseWorkerAdmission,
  withOStateLeasesWorkerAdmission,
  type OStateLeaseWorkerAuthority,
} from "./o-state-lease-worker-owner.js";
import { loadOStateLeaseWorkerStore } from "./o-state-lease-worker-storage.js";
import type { OStateLeaseIdentity } from "./o-state-lease.types.js";
import type { OStateWorkerContext } from "./o-state-worker-context.types.js";
import type { DomainScope } from "./o-state-worker-store.types.js";

export { prepareOStateLeaseStorageRuntime as prepareOStateLeaseWorkerRuntime } from "./o-state-lease-worker-storage.js";

export function runWithOStateLeaseWorker<T>(
  lease: OStateWorkerLeaseContext,
  context: OStateWorkerContext,
  operation: (scope: DomainScope, identity: OStateLeaseIdentity) => Promise<T>,
  authority?: OStateLeaseWorkerAuthority,
): Promise<T> {
  return withOStateLeaseWorkerAdmission(
    lease,
    context.admission.databasePath,
    async (admission) => {
      const { runOStateWorkerOperation } = await loadOStateLeaseWorkerStore();
      return runOStateWorkerOperation(
        context,
        (scope) => operation(scope, admission.identity),
        {
          assertCurrent: admission.assertCurrent,
          createAdmission: admission.createAdmission,
          signal: authority?.signal,
        },
      );
    },
    authority,
  );
}

export function runWithOStateLeasesWorker<T>(
  leases: readonly OStateWorkerLeaseContext[],
  context: OStateWorkerContext,
  operation: (scope: DomainScope, identities: readonly OStateLeaseIdentity[]) => Promise<T>,
  authority?: OStateLeaseWorkerAuthority,
): Promise<T> {
  return withOStateLeasesWorkerAdmission(
    leases,
    context,
    async (admission) => {
      const { runOStateWorkerOperation } = await loadOStateLeaseWorkerStore();
      admission.assertCurrent();
      return runOStateWorkerOperation(
        context,
        (scope) => operation(scope, admission.identities),
        {
          assertCurrent: admission.assertCurrent,
          createAdmission: admission.createAdmission,
          signal: authority?.signal,
        },
      );
    },
    authority,
  );
}
