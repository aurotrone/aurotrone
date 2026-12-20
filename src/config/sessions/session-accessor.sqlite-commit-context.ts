import { createDeferredCore } from "../../shared/deferred.js";
import { assertAgentDatabaseAdmitted } from "../../state/agent-database-admission.js";
import { retainAgentDatabase } from "../../state/o-agent-db-borrower.js";
import { isOAgentDatabasePathCurrent } from "../../state/o-agent-db-identity.js";
import { agentDatabaseLifecycle } from "../../state/o-agent-db-lifecycle.js";
import { registerOAgentDatabaseAsyncResource } from "../../state/o-agent-db-resources.js";
import type { OAgentDatabase } from "../../state/o-agent-db.js";
import { getODatabaseMaintenanceScope } from "../../state/o-state-db-async-lifecycle.js";
import {
  captureOStateDatabaseReadAdmission,
  registerOStateDatabaseAsyncResource,
} from "../../state/o-state-db-cache.js";
import { resolveOStateSqlitePath } from "../../state/o-state-db.paths.js";
import type { SessionEntryCommitContext } from "./session-accessor.types.js";

export async function withNativeSessionCommitContext<T>(
  database: OAgentDatabase,
  env: NodeJS.ProcessEnv,
  commit: (source?: SessionEntryCommitContext) => T,
  afterCommitted?: (context: SessionEntryCommitContext) => Promise<void>,
): Promise<T> {
  if (!afterCommitted) {
    return commit();
  }
  if (database.db.isTransaction) {
    throw new Error("Session commit follow-up requires an outer transaction");
  }
  const capturedEnv = Object.freeze({ ...env });
  const state = captureOStateDatabaseReadAdmission(
    resolveOStateSqlitePath(capturedEnv),
  );
  const maintenance = getODatabaseMaintenanceScope();
  const completion = createDeferredCore();
  let active = true;
  const revoke = () => {
    active = false;
  };
  const context: SessionEntryCommitContext = {
    env: capturedEnv,
    assertCurrent() {
      if (
        !active ||
        agentDatabaseLifecycle.databases.get(database.path) !== database ||
        !isOAgentDatabasePathCurrent(database)
      ) {
        throw new Error("Session commit owner is no longer current");
      }
      if (agentDatabaseLifecycle.failures.has(database.path)) {
        throw agentDatabaseLifecycle.failures.get(database.path);
      }
      state.assertCurrent();
      maintenance?.assertAdmission();
      assertAgentDatabaseAdmitted(database.agentId, { env: capturedEnv });
    },
  };
  context.assertCurrent();
  const release = retainAgentDatabase(database.db);
  let unregisterAgent: (() => void) | undefined;
  let unregisterState: (() => void) | undefined;
  try {
    unregisterAgent = registerOAgentDatabaseAsyncResource({
      agentId: database.agentId,
      path: database.path,
      revoke,
      close: () => completion.promise,
    });
    unregisterState = registerOStateDatabaseAsyncResource({
      admission: state,
      close: async () => {
        revoke();
        await completion.promise;
      },
    });
    const result = commit(context);
    await afterCommitted(context);
    return result;
  } finally {
    revoke();
    release();
    completion.resolve();
    unregisterAgent?.();
    unregisterState?.();
  }
}
