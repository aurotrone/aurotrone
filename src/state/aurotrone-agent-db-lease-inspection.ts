import fs from "node:fs";
import path from "node:path";
import { withEngineStoreAdmission } from "../infra/database-engine/admission-scope.js";
import { hasErrnoCode } from "../infra/errno.js";
import type { EngineConnection } from "../infra/sql-connection.js";
import { isPostgresSqlConnection } from "../infra/sql-connection.js";
import { runWithSqliteBusyTimeout } from "../infra/sqlite-busy-timeout.js";
import { resolveSqliteInspectionSignal } from "../infra/sqlite-readonly-worker-context.js";
import { prepareSqliteReadOnlyLocation } from "../infra/sqlite-snapshot-source.js";
import { isLiveStateRead } from "./artifact-preserving-state-reads.js";
import { createAgentDatabaseLeaseStaleReasonReader } from "./o-agent-db-lease-provenance.js";
import { readAgentDatabaseLeases } from "./o-agent-db-lease-rows.js";
import { OAgentDatabaseLeaseActiveError } from "./o-agent-db-lease.js";
import { AurotroneStateDatabaseCache } from "./o-state-db-cache.js";
import type {
  OStateDatabaseOptions,
  OStateSchemaReadAdmission,
} from "./o-state-db-contract.js";
import { isStatePostgres } from "./o-state-db-engine.js";
import { withOStateReadOnlyLocation } from "./o-state-db-read-connection.js";
import { tableExists } from "./o-state-db-schema-helpers.js";
import { resolveOStateSqlitePath } from "./o-state-db.paths.js";

export async function readActiveOAgentDatabaseLeasesReadOnly(
  options: OStateDatabaseOptions = {},
  admitSchema?: OStateSchemaReadAdmission,
  signal = resolveSqliteInspectionSignal(),
): Promise<ReturnType<typeof readAgentDatabaseLeases>> {
  signal?.throwIfAborted();
  const pathname = path.resolve(options.path ?? resolveOStateSqlitePath(options.env));
  try {
    await fs.promises.stat(pathname);
  } catch (error) {
    if (hasErrnoCode(error, "ENOENT")) {
      return [];
    }
    throw error;
  }
  const cached = AurotroneStateDatabaseCache.isOStateDatabaseOpen(pathname)
    ? AurotroneStateDatabaseCache.getOStateDatabaseIfOpenAtPath(pathname)
    : undefined;
  if (!cached) {
    const prepared =
      isStatePostgres() || isLiveStateRead()
        ? undefined
        : await prepareSqliteReadOnlyLocation(pathname, {
            signal,
            preserveSourceArtifacts: true,
            requireCleanup: true,
            reuse: true,
          });
    try {
      signal?.throwIfAborted();
      return withEngineStoreAdmission(() =>
        withOStateReadOnlyLocation(
          ({ db }) => readActiveOAgentDatabaseLeasesInDatabase(db),
          pathname,
          prepared?.location ?? pathname,
          admitSchema,
          undefined,
          prepared?.cleanupRoot,
        ),
      );
    } finally {
      await prepared?.cleanupAsync();
    }
  }
  signal?.throwIfAborted();
  return withEngineStoreAdmission(() => {
    const closeAdmission = isPostgresSqlConnection(cached.db)
      ? undefined
      : admitSchema?.(cached.db);
    try {
      return readActiveOAgentDatabaseLeasesInDatabase(cached.db);
    } finally {
      closeAdmission?.();
    }
  });
}

function readActiveOAgentDatabaseLeasesInDatabase(database: EngineConnection) {
  const read = () => {
    if (!tableExists(database, "agent_database_leases")) {
      return [];
    }
    const staleReasonFor = createAgentDatabaseLeaseStaleReasonReader();
    return readAgentDatabaseLeases(database).filter((row) => !staleReasonFor(row));
  };
  return isPostgresSqlConnection(database) ? read() : runWithSqliteBusyTimeout(database, 250, read);
}

export async function assertNoOAgentDatabaseLeasesReadOnly(
  options: OStateDatabaseOptions = {},
  admitSchema?: OStateSchemaReadAdmission,
  signal?: AbortSignal,
): Promise<void> {
  const owners = await readActiveOAgentDatabaseLeasesReadOnly(options, admitSchema, signal);
  const [owner] = owners;
  if (owner) {
    throw new OAgentDatabaseLeaseActiveError(
      `Agent ${owner.agent_id} database is still open in process ${owner.owner_pid}; stop the Gateway and other Aurotrone processes, or reboot, then rerun aurotrone doctor --fix.`,
      [...new Set(owners.map((row) => row.owner_pid))],
    );
  }
}
