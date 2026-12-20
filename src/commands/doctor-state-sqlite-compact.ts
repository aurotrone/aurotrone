import fs from "node:fs";
import { resolveSqliteDatabaseFilePaths } from "../infra/sqlite-files.js";
import { clearODatabaseQuarantine } from "../state/o-quarantine-store.js";
import {
  assertOStateDatabaseForMaintenance,
  clearOStateDatabaseOpenFailure,
  ensureOStatePermissions,
  isOStateDatabaseOpen,
} from "../state/o-state-db.js";
import { resolveOStateSqlitePath } from "../state/o-state-db.paths.js";
import { assertOStateWriteAllowed } from "../state/o-state-ownership.js";
import { compactDoctorSqliteFile } from "./doctor-sqlite-compact.js";
import { withDoctorSqliteMaintenanceLock } from "./doctor-sqlite-maintenance-lock.js";

export async function runDoctorStateSqliteCompact(options: { env?: NodeJS.ProcessEnv } = {}) {
  const env = options.env ?? process.env;
  const sqlitePath = resolveOStateSqlitePath(env);
  const stat = fs.lstatSync(sqlitePath, { throwIfNoEntry: false });
  if (!stat) {
    return {
      mode: "compact" as const,
      path: sqlitePath,
      reason: "missing" as const,
      skipped: true as const,
    };
  }
  if (!stat.isFile()) {
    throw new Error(`Aurotrone state database is not a regular file: ${sqlitePath}`);
  }
  return await withDoctorSqliteMaintenanceLock({
    env,
    operation: "state SQLite compaction",
    protectedPaths: resolveSqliteDatabaseFilePaths(sqlitePath),
    run: (authority) => {
      authority.assertCurrent();
      if (isOStateDatabaseOpen()) {
        throw new Error(
          "The shared Aurotrone state database is already open in this process. Stop Aurotrone and retry.",
        );
      }

      const compact = compactDoctorSqliteFile({
        afterSuccess: () => {
          if (!clearODatabaseQuarantine(sqlitePath, { env })) {
            throw new Error(
              `Aurotrone state database ${sqlitePath} was compacted, but its persisted quarantine record could not be cleared. Rerun aurotrone doctor --fix so the database is not refused again.`,
            );
          }
          clearOStateDatabaseOpenFailure(sqlitePath);
          ensureOStatePermissions(sqlitePath, env);
        },
        sqlitePath,
        validateBeforeMutation: (database) => {
          authority.assertCurrent();
          assertOStateWriteAllowed({ database, databasePath: sqlitePath, env });
          assertOStateDatabaseForMaintenance(database, { pathname: sqlitePath });
        },
      });
      return {
        ...compact,
        mode: "compact" as const,
        path: sqlitePath,
        skipped: false as const,
      };
    },
  });
}
