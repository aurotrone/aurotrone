import { createAbortError } from "../../infra/abort-signal.js";
import { withOAgentDatabaseReadOnly } from "../../state/o-agent-db-readonly.js";
import { isAgentDatabaseClosing } from "../../state/o-agent-db-resources.js";
import {
  resolveOAgentSqlitePath,
  type OAgentDatabaseOptions,
} from "../../state/o-agent-db.js";
import {
  captureOAgentDatabaseExecutionAsync,
  supportsOAgentDatabaseExecution,
} from "../../state/o-agent-execution.js";
import { sessionTranscriptIndexNeedsReconcile } from "./session-transcript-index.js";
import { sessionStoreLane } from "./session-transcript-worker-resources.js";
import { withSessionHistoryWorkerDatabase } from "./session-transcript-worker-runtime.js";

export type SessionTranscriptReconcileParams = OAgentDatabaseOptions & {
  preferredSessionId?: string;
  assertCurrent?: () => void;
  signal?: AbortSignal;
};

export type PreparedReconcileParams = SessionTranscriptReconcileParams & {
  env: NodeJS.ProcessEnv;
};
export function prepareReconcileParams(
  params: SessionTranscriptReconcileParams,
): PreparedReconcileParams {
  const path = resolveOAgentSqlitePath(params);
  return {
    ...params,
    path,
    env: { ...(params.env ?? process.env) },
  };
}

export async function readSessionTranscriptProjectionStatus(
  databaseOptions: PreparedReconcileParams,
  sessionId: string,
  abortSignal?: AbortSignal,
): Promise<boolean> {
  if (supportsOAgentDatabaseExecution(databaseOptions)) {
    const closing = isAgentDatabaseClosing({
      agentId: databaseOptions.agentId,
      path: resolveOAgentSqlitePath(databaseOptions),
    });
    if (closing) {
      if (abortSignal?.aborted) {
        throw createAbortError("Operation aborted", { cause: abortSignal.reason });
      }
      return false;
    }
    const execution = await captureOAgentDatabaseExecutionAsync(databaseOptions);
    try {
      execution.assertCurrent();
      return await withSessionHistoryWorkerDatabase(
        databaseOptions,
        (owner) => owner.readProjectionStatus({ env: databaseOptions.env, sessionId }, abortSignal),
        sessionStoreLane,
      );
    } finally {
      await execution.release();
    }
  }
  const pending = withOAgentDatabaseReadOnly(
    ({ db }) => sessionTranscriptIndexNeedsReconcile(db, sessionId),
    databaseOptions,
  );
  return pending.found && pending.value;
}
