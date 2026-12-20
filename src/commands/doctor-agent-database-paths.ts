import { existsSync } from "node:fs";
import { note } from "../../packages/terminal-core/src/note.js";
import { executeSqliteQuerySync, getNodeSqliteKysely } from "../infra/kysely-sync.js";
import { readOnlyOpenWouldCreateSqliteSidecars } from "../infra/sqlite-files.js";
import {
  planOAgentDatabasePathRepairs,
  repairOAgentDatabasePaths,
} from "../state/o-agent-db-path-repair.js";
import { invalidateRegisteredAgentDatabasesMemo } from "../state/o-agent-db-registry-listing.js";
import { withExistingOStateDatabaseCurrentReadOnly } from "../state/o-state-db-readonly.js";
import type { DB } from "../state/o-state-db.generated.js";
import { runOStateWriteTransaction } from "../state/o-state-db.js";
import { resolveOStateSqlitePath } from "../state/o-state-db.paths.js";
import { isUpdateDoctorLintPass } from "./doctor/shared/update-phase.js";

export function noteDoctorAgentDatabasePathHealth(params: {
  env: NodeJS.ProcessEnv;
  shouldRepair: boolean;
}): string[] {
  if (!params.shouldRepair || !agentDatabasePathRepairsMayExist(params.env)) {
    return [];
  }
  const report = runOStateWriteTransaction(
    (database) => repairOAgentDatabasePaths(database, isUpdateDoctorLintPass(params.env)),
    { env: params.env },
    { operationLabel: "doctor.agent-database-paths" },
  );
  if (report.repaired > 0) {
    invalidateRegisteredAgentDatabasesMemo({ env: params.env });
    note(`Repaired ${report.repaired} agent database path registration(s).`, "Doctor changes");
  }
  if (report.warnings.length > 0) {
    note(report.warnings.join("\n"), "Doctor warnings");
  }
  return report.warnings;
}

function countOAgentDatabasePathRepairs(env: NodeJS.ProcessEnv): number {
  return (
    withExistingOStateDatabaseCurrentReadOnly(
      ({ db, path }) =>
        planOAgentDatabasePathRepairs(
          path,
          executeSqliteQuerySync(
            db,
            getNodeSqliteKysely<Pick<DB, "agent_databases">>(db)
              .selectFrom("agent_databases")
              .selectAll()
              .orderBy("last_seen_at", "desc")
              .orderBy("path"),
          ).rows,
        ).pending,
      { env, allowNativeRead: true },
    ) ?? 0
  );
}

function agentDatabasePathRepairsMayExist(env: NodeJS.ProcessEnv): boolean {
  const statePath = resolveOStateSqlitePath(env);
  try {
    return (
      (existsSync(statePath) && readOnlyOpenWouldCreateSqliteSidecars(statePath)) ||
      countOAgentDatabasePathRepairs(env) > 0
    );
  } catch {
    return true;
  }
}
