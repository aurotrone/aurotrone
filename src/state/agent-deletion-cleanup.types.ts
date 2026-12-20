import type { AgentDeletionWorkerGuard } from "./agent-deletion-worker-contract.js";
import type { WorkerLeaseScope } from "./o-state-lease-worker-owner.js";

export type AgentDeletionCleanupWorkerAuthority = {
  assertCurrentHost(this: void): void;
  runWithLeaseAdmission<T>(
    operation: (scope: WorkerLeaseScope, guard: AgentDeletionWorkerGuard) => Promise<T>,
  ): Promise<T>;
};
