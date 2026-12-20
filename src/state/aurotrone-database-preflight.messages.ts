import { SqliteReadOnlyInspectionContentionError } from "../infra/sqlite-readonly-worker-protocol.js";
import { isSqliteSnapshotCapacityError } from "../infra/sqlite-snapshot-capacity-error.js";
import {
  describeRunningOBuild,
  isNewerSqliteWriterVersion,
  SqliteSchemaVersionError,
} from "../infra/sqlite-user-version.js";
import { VERSION } from "../version.js";
import type {
  DeferredStateSchemaPublication,
  IncompatibleODatabase,
  IndeterminateODatabase,
  ODatabaseSchemaPreflightOperation,
} from "./o-database-preflight.types.js";
import { AUROTRONE_DATABASE_SCHEMA_DOCS_URL } from "./o-state-db-contract.js";
import type { StateSchemaPublicationBlocker } from "./o-state-schema-publication.js";

export class ODatabaseSchemaPreflightError extends SqliteSchemaVersionError {
  constructor(
    readonly incompatibleDatabases: readonly IncompatibleODatabase[],
    options: { operation?: ODatabaseSchemaPreflightOperation } = {},
  ) {
    const operation = options.operation ?? "gateway-startup";
    super(formatIncompatibleDatabaseSchemas(incompatibleDatabases, operation));
    this.name = "ODatabaseSchemaPreflightError";
  }
}

function isReadableByThisBuild(database: IncompatibleODatabase): boolean {
  return database.readerFloor !== undefined && database.readerFloor <= database.supportedVersion;
}

function formatIncompatibleDatabase(database: IncompatibleODatabase): string {
  const agent = database.agentId ? ` for agent ${database.agentId}` : "";
  const writer = isNewerSqliteWriterVersion(database.writerAppVersion)
    ? `It was written by Aurotrone ${database.writerAppVersion}; it is newer than this Gateway (${VERSION}).`
    : `writer build ${database.writerAppVersion ?? "unknown"}.`;
  const floor = isReadableByThisBuild(database)
    ? ` Its reader floor is schema ${database.readerFloor}, which this build can read.`
    : "";
  return `${database.kind} database${agent} ${database.path} uses schema ${database.foundVersion}; this build supports ${database.supportedVersion}; ${writer}${floor}`;
}

function formatIncompatibleDatabaseSchemas(
  incompatibleDatabases: readonly IncompatibleODatabase[],
  operation: ODatabaseSchemaPreflightOperation,
): string {
  const prefix =
    operation === "doctor"
      ? "Doctor refused to continue"
      : operation === "gateway-restart"
        ? "Gateway refused restart"
        : "Gateway refused startup";
  return (
    `${prefix} because ${incompatibleDatabases.length} Aurotrone database schema(s) are newer than this build. ` +
    `${incompatibleDatabases.map(formatIncompatibleDatabase).join(" ")} ` +
    `Refused by ${describeRunningOBuild()}. ` +
    (operation === "doctor" && incompatibleDatabases.every(isReadableByThisBuild)
      ? "Doctor maintenance needs a build that supports these schemas. No backup restore is needed: use the newer install, or run aurotrone update, then run Doctor again. "
      : incompatibleDatabases.some((database) =>
            isNewerSqliteWriterVersion(database.writerAppVersion),
          )
        ? "Use the newer install that supports these schemas, or run aurotrone update to update this Gateway service before restarting. To use an older build, stop the service and restore your pre-upgrade backup created with aurotrone backup create. "
        : "Run a build at least as new as the writer that supports these schemas, or stop the service and restore your pre-upgrade backup created with aurotrone backup create. ") +
    `See ${AUROTRONE_DATABASE_SCHEMA_DOCS_URL}.`
  );
}

export function createIndeterminateDatabaseReadinessError(
  indeterminate: readonly IndeterminateODatabase[],
  operation: ODatabaseSchemaPreflightOperation,
  causes: WeakMap<IndeterminateODatabase, unknown>,
): unknown {
  const failures = indeterminate.flatMap((row) => (causes.has(row) ? [causes.get(row)] : []));
  if (operation === "gateway-startup" && indeterminate.length === 1 && failures.length === 1) {
    return failures[0];
  }
  const shown = indeterminate
    .toSorted((left, right) => left.path.localeCompare(right.path))
    .map((database) => {
      const guidance =
        operation !== "doctor"
          ? ""
          : causes.get(database) instanceof SqliteReadOnlyInspectionContentionError
            ? " Wait a moment for write activity to settle, then retry the inspection."
            : isSqliteSnapshotCapacityError(causes.get(database))
              ? " Free snapshot disk space or quota, then retry the inspection."
              : " Stop Aurotrone processes, then restore the affected database from a verified backup.";
      return `${database.kind}${database.agentId ? ` ${database.agentId}` : ""} ${database.path}: ${database.reason}${guidance}`;
    });
  const action =
    operation === "doctor"
      ? "Doctor could not complete repair"
      : operation === "gateway-startup"
        ? "Gateway refused startup"
        : "Gateway refused restart";
  return new Error(
    `${action} because persisted database readiness could not be verified:\n${shown.join("\n")}${operation === "doctor" ? "" : "\nStop the Gateway and other Aurotrone processes, run aurotrone doctor --fix, then retry."}`,
    { cause: new AggregateError(failures) },
  );
}

export function describeDeferredStateSchemaPublication(
  blocker: StateSchemaPublicationBlocker | undefined,
  databasePath: string,
  foundVersion: number,
  contentVersion: number,
): DeferredStateSchemaPublication {
  return {
    kind: "state",
    path: databasePath,
    foundVersion,
    contentVersion,
    ...(blocker ? { runId: blocker.runId, publishAfterMs: blocker.publishAfterMs } : {}),
    message: blocker
      ? `Schema content applied; version publication deferred until update run ${blocker.runId} finishes and its five-minute grace expires (or the running driver is abandoned for 30 minutes).`
      : "Schema content applied; version publication will complete on the next writable database open.",
  };
}
