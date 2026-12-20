import { formatErrorMessage } from "../../infra/errors.js";
import { revokeSqliteDatabaseAdmissionsForPath } from "../../infra/sqlite-database-admission.js";
import { closeOStateDatabaseByPathAsync } from "../../state/o-state-db.js";
import { resolveOStateSqlitePath } from "../../state/o-state-db.paths.js";
import { suspendUpdateProgressForDoctor } from "./progress.js";
import type { UpdateCommandOptions } from "./shared.js";

export async function withUpdateStateReleasedAcrossRestart<T>(
  run: UpdateCommandOptions["run"],
  restart: () => Promise<T>,
): Promise<T> {
  const statePath = resolveOStateSqlitePath(run?.env ?? process.env);
  const resumeProgress = run ? await suspendUpdateProgressForDoctor(run.runId) : () => {};
  const reopen = async () => {
    try {
      await closeOStateDatabaseByPathAsync(statePath);
    } finally {
      try {
        revokeSqliteDatabaseAdmissionsForPath(statePath);
      } finally {
        resumeProgress();
      }
    }
  };
  let result: T;
  try {
    await closeOStateDatabaseByPathAsync(statePath);
    result = await restart();
  } catch (error) {
    await reopen().catch((reopenError: unknown) => {
      throw new AggregateError([error, reopenError], formatErrorMessage(error), { cause: error });
    });
    throw error;
  }
  await reopen();
  return result;
}
