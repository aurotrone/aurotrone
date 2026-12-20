import type { OStateDatabaseOptions } from "../state/o-state-db-contract.js";
import type { OStateWorkerLeaseContext } from "../state/o-state-lease-context.js";
import type { OStateWorkerContext } from "../state/o-state-worker-context.types.js";

export type TemplateMutationStateOptions = OStateDatabaseOptions & {
  stateMode?: "worker";
  assertCurrent?: () => void;
  prepareEffect?: () => Promise<void>;
  leaseSet?: {
    context: OStateWorkerContext;
    leases: readonly OStateWorkerLeaseContext[];
  };
};
