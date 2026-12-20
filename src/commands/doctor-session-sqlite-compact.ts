import fs from "node:fs";
import { safeStatSync } from "@aurotrone/fs-safe/path";
import type { SessionStoreTarget } from "../config/sessions/targets.js";
import { resolveTargetSqliteOptions } from "../infra/session-sqlite-migration-readers.js";
import { invalidateOAgentDatabaseIntegrityBeforeMutation } from "../state/o-agent-db-lease.js";
import { withAgentDatabaseMaintenanceLease } from "../state/o-agent-db-maintenance-lease.js";
import {
  assertOAgentDatabaseForMaintenance,
  migrateOAgentDatabaseForMaintenance,
} from "../state/o-agent-db-maintenance.js";
import { ensureOAgentDatabasePermissions } from "../state/o-agent-db-permissions.js";
import {
  clearOAgentDatabaseOpenFailure,
  isOAgentDatabaseOpen,
  resolveOAgentSqlitePath,
} from "../state/o-agent-db.js";
import type { DoctorSessionSqliteCompactReport } from "./doctor-session-sqlite-types.js";
import { compactDoctorSqliteFile } from "./doctor-sqlite-compact.js";

export async function compactDoctorSessionSqliteTarget(
  target: SessionStoreTarget,
  options: { env?: NodeJS.ProcessEnv; operation?: "import-finalize" } = {},
): Promise<DoctorSessionSqliteCompactReport> {
  const databaseOptions = resolveTargetSqliteOptions(target, options.env);
  const sqlitePath = resolveOAgentSqlitePath(databaseOptions);
  const walSizeBytes = safeStatSync(`${sqlitePath}-wal`)?.size ?? 0;
  const stat = fs.lstatSync(sqlitePath, { throwIfNoEntry: false });
  if (!stat) {
    return {
      dbSizeAfterBytes: 0,
      dbSizeBeforeBytes: 0,
      freelistAfterPages: 0,
      freelistBeforePages: 0,
      pageSizeBytes: 0,
      reclaimedBytes: 0,
      skipped: true,
      walSizeAfterBytes: walSizeBytes,
      walSizeBeforeBytes: walSizeBytes,
    };
  }
  if (!stat.isFile()) {
    throw new Error(`Aurotrone agent database is not a regular file: ${sqlitePath}`);
  }
  if (isOAgentDatabaseOpen(sqlitePath)) {
    throw new Error(
      `Aurotrone agent database ${sqlitePath} is already open in this process. Stop Aurotrone and retry.`,
    );
  }
  const requireQuarantineCleared = () => {
    if (!clearOAgentDatabaseOpenFailure(sqlitePath, { env: options.env })) {
      throw new Error(
        `Aurotrone agent database ${sqlitePath} was repaired, but its persisted quarantine record could not be cleared. Rerun aurotrone doctor --fix so the database is not refused again.`,
      );
    }
  };
  const compactTarget = () => {
    invalidateOAgentDatabaseIntegrityBeforeMutation(sqlitePath);
    const compact = compactDoctorSqliteFile({
      operation: options.operation,
      afterSuccess: () => {
        requireQuarantineCleared();
        ensureOAgentDatabasePermissions(sqlitePath, databaseOptions);
      },
      sqlitePath,
      validateBeforeMutation: (database) =>
        assertOAgentDatabaseForMaintenance(database, {
          agentId: databaseOptions.agentId,
          pathname: sqlitePath,
        }),
    });
    return {
      dbSizeAfterBytes: compact.after.dbSizeBytes,
      dbSizeBeforeBytes: compact.before.dbSizeBytes,
      freelistAfterPages: compact.after.freelistPages,
      freelistBeforePages: compact.before.freelistPages,
      pageSizeBytes: compact.before.pageSizeBytes || compact.after.pageSizeBytes,
      reclaimedBytes: compact.reclaimedBytes,
      skipped: false,
      walSizeAfterBytes: compact.after.walSizeBytes,
      walSizeBeforeBytes: compact.before.walSizeBytes,
    };
  };
  return options.operation === "import-finalize"
    ? withAgentDatabaseMaintenanceLease({ env: databaseOptions.env }, async (maintenance) => {
        await migrateOAgentDatabaseForMaintenance(
          { agentId: databaseOptions.agentId, pathname: sqlitePath },
          maintenance,
        );
        maintenance.assertOwned();
        requireQuarantineCleared();
        return compactTarget();
      })
    : compactTarget();
}
