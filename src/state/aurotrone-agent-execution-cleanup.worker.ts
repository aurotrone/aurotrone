import type { SqliteWorkerCommand } from "../infra/sqlite-worker-contract.js";
import { requestSqliteWorkerOperationAdmission } from "../infra/sqlite-worker-operation-admission.js";
import { releaseExitedOAgentDatabaseLeaseInDatabase } from "./o-agent-db-lease-rows.js";
import { requireOStateDatabaseIdentity } from "./o-state-db-cache.js";
import type { OStateDatabase } from "./o-state-db-contract.js";
import { runOStateWriteTransaction } from "./o-state-db.js";
import type { OStateWorkerCleanupOperations } from "./o-state-worker-contract.js";

export function executeAgentDatabaseCleanupCommand(
  command: SqliteWorkerCommand<
    Pick<OStateWorkerCleanupOperations, "agentDatabases.releaseExitedLease">
  >,
  database: OStateDatabase,
  env: NodeJS.ProcessEnv,
): void {
  runOStateWriteTransaction(
    (current) => {
      if (
        current.path !== command.input.sharedStatePath ||
        requireOStateDatabaseIdentity(current).key !== command.input.sharedStateIdentity
      ) {
        throw new Error("Retired agent cleanup cannot adopt a replacement shared database");
      }
      releaseExitedOAgentDatabaseLeaseInDatabase(
        current.db,
        command.input,
        command.input.outcome,
        () =>
          requestSqliteWorkerOperationAdmission({
            stage: "prepare",
            facts: "agent-integrity-invalidated",
          }),
      );
    },
    { database, path: database.path, env },
  );
}
