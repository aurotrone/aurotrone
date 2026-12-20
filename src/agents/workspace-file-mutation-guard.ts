import { withEngineStoreAdmission } from "../infra/database-engine/admission-scope.js";
import {
  assertAgentDeletionRecoveryHoldPredicate,
  type AgentDeletionRecoveryHoldPredicate,
} from "../state/agent-deletion-journal-recovery.kernel.js";
import { withExistingOStateDatabaseCurrentReadOnly } from "../state/o-state-db-readonly.js";
import type { WorkspaceStateGuard } from "./workspace-state-store.worker-contract.js";

export function assertCurrentAgentDeletionRecoveryHolds(
  predicate: AgentDeletionRecoveryHoldPredicate,
): void {
  withEngineStoreAdmission(() =>
    withExistingOStateDatabaseCurrentReadOnly(
      (database) => assertAgentDeletionRecoveryHoldPredicate(database, predicate),
      { allowNativeRead: true },
    ),
  );
}

export function createWorkspaceFileMutationGuard(
  guard?: WorkspaceStateGuard,
): (() => void) | undefined {
  if (!guard) {
    return undefined;
  }
  return () => {
    guard.assertHost?.();
    guard.beforeLegacyApply?.();
    const predicate = guard.recoveryHoldPredicate;
    if (predicate?.applies) {
      assertCurrentAgentDeletionRecoveryHolds(predicate);
    }
  };
}
