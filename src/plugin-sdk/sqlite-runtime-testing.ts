import {
  appendTranscriptEvent,
  type SessionTranscriptAccessScope,
  type TranscriptEvent,
} from "../config/sessions/session-accessor.js";

export async function appendSqliteSessionTranscriptEventForTest(
  params: SessionTranscriptAccessScope & { event: TranscriptEvent },
): Promise<void> {
  await appendTranscriptEvent(params, params.event);
}

export { withSessionHistoryBudgetSweepsForTest } from "../config/sessions/session-history-budget.test-support.js";
export {
  cleanupSessionStateForTest,
  useSessionStoreTempDirs,
} from "../test-utils/session-state-cleanup.js";
export { requireNativeSqliteDatabase } from "../test-utils/native-sqlite.js";
export { drainSessionDiskBudgetWorkers } from "../config/sessions/disk-budget-runtime.js";
export { getTrackedWorkerLifecycleSnapshot } from "../infra/worker-cpu.js";
export { formatSqliteSessionFileMarker } from "../config/sessions/legacy-sqlite-marker.js";
export { appendSqliteTrajectoryRuntimeEvents } from "../trajectory/runtime-store.test-support.js";
export {
  loadSqliteTrajectoryRuntimeEvents,
  type SqliteTrajectoryRuntimeScope,
} from "../trajectory/runtime-store.sqlite.js";
export { createTrajectoryRuntimeRecorder as createTrajectoryRuntimeRecorderForTest } from "../trajectory/runtime.js";
export { exportTrajectoryBundle as exportTrajectoryBundleForTest } from "../trajectory/export.js";
export { type TrajectoryEvent as SqliteTrajectoryRuntimeEventForTest } from "../trajectory/types.js";
export {
  closeOAgentDatabasesAsync,
  closeOAgentDatabasesForTest,
  openOAgentDatabase,
} from "../state/o-agent-db.js";
export {
  closeOStateDatabaseAsync,
  closeOStateDatabaseByPathAsync,
  closeOStateDatabaseForTest,
  openOStateDatabase,
} from "../state/o-state-db.js";
export { withStateMigrationBackupForTest } from "../state/o-state-schema.test-support.js";
export { createODatabaseMaintenanceScope } from "../state/o-state-db-async-lifecycle.js";
export { readODatabaseQuarantineFailure } from "../state/o-quarantine-store.js";

export { observeHostDataSql } from "../../test/helpers/sqlite-statement-execution-counter.js";
export { useSqliteWorkerFault } from "../../test/helpers/sqlite-worker-fault.js";

export { withNativeSessionMutationForTest } from "./test-helpers/native-session-mutation.js";
