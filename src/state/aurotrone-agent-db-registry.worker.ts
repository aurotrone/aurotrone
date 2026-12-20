import { assertDatabasePathIdentity } from "../infra/sqlite-worker-identity.js";
import {
  deferSqliteWorkerCommitReceipt,
  requestSqliteWorkerOperationAdmission,
} from "../infra/sqlite-worker-operation-admission.js";
import type { AgentDatabaseRegistryWorkerOperations } from "./o-agent-db-contract.js";
import { unregisterOAgentDatabase } from "./o-agent-db-registry.js";
import { requireOStateDatabaseIdentity } from "./o-state-db-cache.js";
import { runOStateWriteTransaction } from "./o-state-db.js";
import type { WorkerOperationHandlers } from "./worker-operation-registry.js";

export const agentDatabaseRegistryOperations = {
  "agentDatabaseRegistry.remove": (
    input: AgentDatabaseRegistryWorkerOperations["agentDatabaseRegistry.remove"]["input"],
    { stateOptions },
  ) => {
    const options = stateOptions();
    return runOStateWriteTransaction((database) => {
      requestSqliteWorkerOperationAdmission({ stage: "transaction", facts: undefined });
      assertDatabasePathIdentity(input.agentPath, input.identity);
      unregisterOAgentDatabase({
        agentId: input.agentId,
        path: input.agentPath,
        env: options.env,
      });
      requestSqliteWorkerOperationAdmission({ stage: "commit", facts: undefined });
      const receipt = {
        agentId: input.agentId,
        agentPath: input.agentPath,
        stateDatabasePath: database.path,
        stateDatabaseIdentity: requireOStateDatabaseIdentity(database).key,
      };
      deferSqliteWorkerCommitReceipt(database.db, receipt);
      return receipt;
    }, options);
  },
} satisfies WorkerOperationHandlers;
