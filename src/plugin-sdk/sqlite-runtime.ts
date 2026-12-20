export type { Generated, Selectable } from "kysely";
export { runQueuedStoreWrite, type StoreWriterQueue } from "../shared/store-writer-queue.js";
export { hasSqliteWorkerOutcomeUnknown } from "../infra/sqlite-worker-contract.js";
export { isSqliteSnapshotCapacityError } from "../infra/sqlite-snapshot-capacity-error.js";
export {
  openSqliteWorkerStore,
  runSqliteWorkerStoreOperation,
  runSqliteWorkerStoreWrite,
  SqliteWorkerError,
  type SqliteWorkerBackend,
  type SqliteWorkerCommand,
  type SqliteWorkerOperations,
  type SqliteWorkerStore,
} from "../infra/sqlite-worker-store.js";
export { requestSqliteWorkerOperationAdmission } from "../infra/sqlite-worker-operation-admission.js";
export {
  readSqliteDatabaseScopedWriteTokenForPath,
  readSqliteDatabaseWriteTokenForPath,
  retireSqliteDatabaseAdmissionForPath,
} from "../infra/sqlite-database-admission.js";
export {
  openOAgentSqliteWorkerStore,
  openOAgentSqliteWorkerStoreV2,
  type OAgentSqliteWorkerStore,
  type OAgentSqliteWorkerAuthorityV2,
  type OAgentSqliteWorkerStoreV2,
} from "../state/o-agent-worker-store.js";

export {
  ensureOAgentDatabaseSchema,
  resolveOAgentSqlitePath,
} from "../state/o-agent-db.js";
export { withOAgentDatabaseReadOnly } from "../state/o-agent-db-readonly.js";
export { withFreshOAgentDatabaseReadOnly } from "../state/o-agent-db-readonly-open.js";
export { readOAgentDatabaseIdentity } from "../state/o-agent-db-identity.js";
export {
  captureOAgentDatabaseExecution,
  supportsOAgentDatabaseExecution,
} from "../state/o-agent-execution.js";
export type { OAgentDatabaseExecution } from "../state/o-agent-execution-contract.js";
export { assertOAgentDatabaseForMaintenance } from "../state/o-agent-db-maintenance.js";
export { ensureOAgentStandingIntentsSchema } from "../state/o-agent-standing-intents-schema.js";
export {
  compileSqliteQueryBindings,
  enableNodeSqliteKyselyStatementCache,
  sqliteStringSet,
} from "../infra/kysely-sync.js";
export { resolveExistingSqliteFileUri } from "../infra/node-sqlite.js";
export { withSqliteReadOnlyInspection } from "../infra/sqlite-maintenance-inspection.js";
export {
  prepareSqliteReadOnlyLocation,
  prepareSqliteReadOnlyLocationSync,
  startSqliteReadOnlyLocationAsync,
} from "../infra/sqlite-snapshot-source.js";
export { assertTransactionUsable } from "../infra/sqlite-transaction.js";
export {
  borrowOAgentDatabase,
  executeSqliteQuerySync,
  executeSqliteQueryTakeFirstSync,
  getNodeSqliteKysely,
  iterateSqliteQuerySync,
  openNodeSqliteDatabase,
  openOAgentDatabase,
  prepareSqliteQuerySync,
  runOAgentWriteAdmission,
  runSqliteImmediateTransaction,
  runSqliteImmediateTransactionSync,
  withOAgentDatabaseAsync,
  withOAgentDatabaseWrite,
} from "./sqlite-runtime-legacy.js";
export { tableExists } from "../state/o-state-db-schema-helpers.js";
