import {
  recordBackupRunInDatabase,
  type PreparedBackupRunRecord,
} from "./backup-run-records.kernel.js";
import { assertOStateDatabaseOwner } from "./o-state-db-maintenance.js";
import { withExistingOStateDatabaseArtifactPreservingReadOnly } from "./o-state-db-readonly.js";
import { isOStateDatabaseOpen } from "./o-state-db.js";
import type { WorkerWriteOperationContext } from "./worker-operation-registry.js";

export const backupRunOperations = {
  "backup.recordOutcome": (
    input: PreparedBackupRunRecord,
    context: WorkerWriteOperationContext,
  ) => {
    const options = context.stateOptions();
    if (!isOStateDatabaseOpen(options.path)) {
      const existing = withExistingOStateDatabaseArtifactPreservingReadOnly(({ db }) => {
        assertOStateDatabaseOwner(db, { pathname: options.path });
        return true;
      }, options);
      if (!existing) {
        return undefined;
      }
    }
    return context.write(({ db }) => recordBackupRunInDatabase(db, input));
  },
};
