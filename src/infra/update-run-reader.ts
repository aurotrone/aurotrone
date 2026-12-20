import fs from "node:fs";
import { getODatabaseMaintenanceScope } from "../state/o-state-db-async-lifecycle.js";
import type {
  OStateDatabaseOptions,
  OStateSchemaReadAdmission,
} from "../state/o-state-db-contract.js";
import { createOStateCurrentWarmReader } from "../state/o-state-db-current-reader.js";
import { isStatePostgres } from "../state/o-state-db-engine.js";
import {
  executeExistingOStateRead,
  withArtifactPreservingStateReads,
  readCurrentOStateDatabaseContentVersion,
  resolveOStateReadPath,
} from "../state/o-state-db-readonly.js";
import { tableExists } from "../state/o-state-db-schema-helpers.js";
import type { DB } from "../state/o-state-db.generated.js";
import { allowsMaintenanceLiveAuthorityReads } from "../state/o-state-maintenance-context.js";
import type { OStateReadOptions } from "../state/o-state-read.types.js";
import { getNodeSqliteKysely, iterateSqliteQuerySync } from "./kysely-sync.js";
import { hasVerifiedLiveSqliteOwner } from "./sqlite-live-owner.js";
import { withUpdateRunRead } from "./update-run-read-admission.js";
import {
  decodeRun,
  readActiveUpdateRun,
  readUpdateRunRecord,
  readUpdateRuns,
  type UpdateRunListInput,
} from "./update-run-read.kernel.js";
import {
  isAcknowledgedAbandonedUpdateRun,
  type UpdateFetchFailure,
  type UpdateRunRecord,
} from "./update-run-record.js";

export function getUpdateRun(
  runId: string,
  options: OStateDatabaseOptions = {},
): UpdateRunRecord | undefined {
  return withUpdateRunRead(
    ({ db }) => (tableExists(db, "update_runs") ? readUpdateRunRecord(db, runId) : undefined),
    options,
  );
}

export function findActiveUpdateRun(
  options: OStateDatabaseOptions = {},
): UpdateRunRecord | undefined {
  return withUpdateRunRead(({ db }) => readActiveUpdateRun(db), options);
}

export function readUpdateRunResolutionHistory(options: OStateDatabaseOptions = {}): {
  failure?: UpdateRunRecord;
  outcome?: UpdateRunRecord;
} {
  return (
    withUpdateRunRead(({ db }) => {
      if (!tableExists(db, "update_runs")) {
        return {};
      }
      const latest = (failedOnly: boolean) => {
        const query = getNodeSqliteKysely<Pick<DB, "update_runs">>(db)
          .selectFrom("update_runs")
          .selectAll()
          .where("status", failedOnly ? "=" : "!=", failedOnly ? "failed" : "skipped")
          .orderBy("created_at_ms", "desc")
          .orderBy("run_id", "desc");
        for (const row of iterateSqliteQuerySync(db, query)) {
          const run = decodeRun(row);
          if (!isAcknowledgedAbandonedUpdateRun(run)) {
            return run;
          }
        }
        return undefined;
      };
      return { failure: latest(true), outcome: latest(false) };
    }, options) ?? {}
  );
}

export async function getUpdateRunAsync(
  runId: string,
  options: OStateDatabaseOptions = {},
): Promise<UpdateRunRecord | undefined> {
  return await withArtifactPreservingStateReads(() =>
    readUpdateRunAsync(runId, options, { preferIndependentWarmRead: true }),
  );
}

export function getUpdateRunForProgressAsync(
  runId: string,
  options: OStateDatabaseOptions = {},
  signal?: AbortSignal,
): Promise<UpdateRunRecord | undefined> {
  return readUpdateRunAsync(runId, options, { live: true, signal });
}

async function readUpdateRunAsync(
  runId: string,
  options: OStateDatabaseOptions,
  readOptions: OStateReadOptions,
): Promise<UpdateRunRecord | undefined> {
  const reply = await executeExistingOStateRead(
    options,
    { type: "updateRuns.get", runId },
    readOptions,
  );
  if (!reply) {
    return undefined;
  }
  return reply.run;
}

export function listUpdateRuns(
  input: UpdateRunListInput = {},
  options: OStateDatabaseOptions & { allowNativeRead?: true } = {},
  openStateSchemaReadAdmission?: OStateSchemaReadAdmission,
): UpdateRunRecord[] {
  return (
    withUpdateRunRead(
      ({ db }) => readUpdateRuns(db, input),
      options,
      openStateSchemaReadAdmission,
    ) ?? []
  );
}

export function createUpdateRunAdmissionReader(
  input: UpdateRunListInput,
  options: OStateDatabaseOptions,
  openStateSchemaReadAdmission: OStateSchemaReadAdmission,
): () => UpdateRunRecord[] {
  const readWarm = createOStateCurrentWarmReader(
    ({ db }) => readUpdateRuns(db, input),
    options,
    openStateSchemaReadAdmission,
  );
  let previous: { version: string; runs: UpdateRunRecord[] } | undefined;
  return () => {
    if (isStatePostgres()) {
      previous = undefined;
      return listUpdateRuns(input, options, openStateSchemaReadAdmission);
    }
    const warm = readWarm();
    if (warm.available) {
      previous = undefined;
      return warm.value;
    }
    const pathname = resolveOStateReadPath(options);
    const scope = getODatabaseMaintenanceScope();
    if (
      (scope && allowsMaintenanceLiveAuthorityReads(scope, pathname)) ||
      (fs.existsSync(`${pathname}-wal`) &&
        fs.existsSync(`${pathname}-shm`) &&
        hasVerifiedLiveSqliteOwner(pathname, { unknownOwner: "return-false" }))
    ) {
      previous = undefined;
      return listUpdateRuns(
        input,
        { ...options, allowNativeRead: true },
        openStateSchemaReadAdmission,
      );
    }
    const version = readCurrentOStateDatabaseContentVersion(options);
    if (version !== undefined && previous?.version === version) {
      return previous.runs;
    }
    previous = undefined;
    const runs = listUpdateRuns(input, options, openStateSchemaReadAdmission);
    if (
      version !== undefined &&
      version === readCurrentOStateDatabaseContentVersion(options)
    ) {
      previous = { version, runs };
    }
    return runs;
  };
}

export async function getUpdateRunStatusAsync(
  options: OStateDatabaseOptions = {},
): Promise<{ activeRun?: UpdateRunRecord; lastRun?: UpdateRunRecord }> {
  return readUpdateRunStatusAsync("updateRuns.status", options);
}

export async function getUpdateRunHistoryStatusAsync(
  options: OStateDatabaseOptions = {},
  readOptions: Pick<OStateReadOptions, "current"> = {},
): Promise<{
  activeRun?: UpdateRunRecord;
  lastRun?: UpdateRunRecord;
  expiredRun?: UpdateRunRecord;
}> {
  return readUpdateRunStatusAsync("updateRuns.historyStatus", options, readOptions);
}

async function readUpdateRunStatusAsync(
  type: "updateRuns.status" | "updateRuns.historyStatus",
  options: OStateDatabaseOptions,
  readOptions: Pick<OStateReadOptions, "current"> = {},
) {
  const reply = await executeExistingOStateRead(
    options,
    { type },
    { ...readOptions, preferIndependentWarmRead: true },
  );
  return reply?.status ?? {};
}

export async function listUpdateRunsAsync(
  input: UpdateRunListInput = {},
  options: OStateDatabaseOptions = {},
  readOptions: Pick<OStateReadOptions, "current"> = {},
): Promise<UpdateRunRecord[]> {
  const reply = await withArtifactPreservingStateReads(() =>
    executeExistingOStateRead(
      options,
      { type: "updateRuns.list", input: { ...input } },
      { ...readOptions, preferIndependentWarmRead: true },
    ),
  );
  if (!reply) {
    return [];
  }
  return reply.runs;
}

export function getLatestUpdateFetchFailure(
  options: OStateDatabaseOptions = {},
): UpdateFetchFailure | undefined {
  return withUpdateRunRead(({ db }) => {
    if (!tableExists(db, "update_runs")) {
      return undefined;
    }
    const query = getNodeSqliteKysely<Pick<DB, "update_runs">>(db)
      .selectFrom("update_runs")
      .selectAll()
      .orderBy("created_at_ms", "desc")
      .orderBy("run_id", "desc");
    let latestAtMs = -Infinity;
    let latestFailure: UpdateFetchFailure | undefined;
    for (const row of iterateSqliteQuerySync(db, query)) {
      const run = decodeRun(row);
      const fetchSteps = run.steps.filter(
        ({ step }) =>
          /^git (?:fetch(?:\s|$)|target inspection fetch$)/u.test(step) ||
          step === "git import admitted target",
      );
      const failed = fetchSteps.findLast((step) => step.status === "failed");
      if (run.reason === "fetch-failed" || failed) {
        const failedAtMs = failed?.endedAtMs ?? run.finishedAtMs ?? run.updatedAtMs;
        if (failedAtMs < latestAtMs) {
          continue;
        }
        const detail = failed?.detail ?? "";
        latestAtMs = failedAtMs;
        latestFailure = {
          reason: "fetch-failed",
          failedAtMs,
          detail: /would clobber existing tag/iu.test(detail)
            ? "tag conflict"
            : /authentication|permission denied|could not read Username|access denied/iu.test(
                  detail,
                )
              ? "authentication failed"
              : /resolve host|network|timed? out|timeout|unreachable/iu.test(detail)
                ? "network error"
                : "fetch-failed",
          runId: run.runId,
        };
      } else {
        for (const step of fetchSteps) {
          if (step.status !== "completed" || step.endedAtMs === undefined) {
            continue;
          }
          const completedAtMs = step.endedAtMs;
          if (completedAtMs > latestAtMs) {
            latestAtMs = completedAtMs;
            latestFailure = undefined;
          }
        }
      }
    }
    return latestFailure;
  }, options);
}
