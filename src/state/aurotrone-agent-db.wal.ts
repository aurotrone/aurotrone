import { createSessionWorkerExecutionSource } from "../config/sessions/session-worker-execution-source.js";
import { isPostgresSqlConnection } from "../infra/sql-connection.js";
import { registerSqliteWalWorkerMaintenance } from "../infra/sqlite-wal-write-admission.js";
import { retainAgentDatabase } from "./o-agent-db-borrower.js";
import type { OAgentDatabase } from "./o-agent-db-contract.js";
import { readOAgentDatabaseIdentity } from "./o-agent-db-identity.js";
import { agentDatabaseLifecycle } from "./o-agent-db-lifecycle.js";
import { registerOAgentDatabaseAsyncResource } from "./o-agent-db-resources.js";
import { runOAgentWorkerWrite } from "./o-agent-write-admission.js";

export function registerOAgentWalMaintenance(
  database: OAgentDatabase,
  env: NodeJS.ProcessEnv,
): void {
  if (isPostgresSqlConnection(database.db)) {
    return;
  }
  const options = { agentId: database.agentId, path: database.path, env };
  const identity = readOAgentDatabaseIdentity(database);
  const expectedIdentity = {
    kind: "file" as const,
    physicalIdentity: identity.identity,
    birthtime: identity.birthtime,
    nativeLocation: identity.filename,
  };
  const controller = new AbortController();
  let pending: Promise<unknown> | undefined;
  let unregister: (() => void) | undefined;
  const cancel = () => {
    controller.abort();
  };
  const assertCurrent = () => {
    controller.signal.throwIfAborted();
    if (agentDatabaseLifecycle.databases.get(database.path) !== database || !database.db.isOpen) {
      throw new Error("Agent WAL maintenance owner changed");
    }
  };
  registerSqliteWalWorkerMaintenance(
    database.db,
    async (request) => {
      if (controller.signal.aborted) {
        return undefined;
      }
      const release = retainAgentDatabase(database.db);
      const active = runOAgentWorkerWrite(
        options,
        async () => {
          assertCurrent();
          unregister = registerOAgentDatabaseAsyncResource({
            ...options,
            revoke: cancel,
            async close() {
              cancel();
              await pending?.catch(() => {});
            },
          });
          const { captureOAgentDatabaseExecution } =
            await import("./o-agent-execution.js");
          assertCurrent();
          const execution = captureOAgentDatabaseExecution(options, { expectedIdentity });
          try {
            const result = await execution.runExisting(
              createSessionWorkerExecutionSource(
                assertCurrent,
                "Agent WAL maintenance authority expired",
              ),
              (worker) => worker.execute({ type: "database.walMaintenance", input: request }),
            );
            assertCurrent();
            execution.assertCurrent();
            return result;
          } finally {
            await execution.release();
          }
        },
        undefined,
        controller.signal,
      );
      pending = active;
      try {
        return await active;
      } finally {
        release();
        pending = undefined;
        unregister?.();
        unregister = undefined;
      }
    },
    cancel,
  );
}
