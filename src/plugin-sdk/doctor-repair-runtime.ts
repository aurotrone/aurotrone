export {
  detectPluginInstallPathIssue,
  formatPluginInstallPathIssue,
} from "../infra/plugin-install-path-warnings.js";
export { removePluginFromConfig } from "../plugins/uninstall-config.js";
export {
  detectOStateDatabaseSchemaMigrations,
  repairOStateDatabaseSchema,
} from "../state/o-state-db.js";
export type { OStateDatabaseSchemaMigration } from "../state/o-state-db.js";
export { backupDoctorSqliteRepair } from "../infra/sqlite-index-recovery.js";

export { inspectDoctorModelReferences } from "../commands/doctor/shared/model-reference-inventory.js";
