import { captureOStateWorkerContext } from "../../state/o-state-worker-context.js";
import type { OStateWorkerContext } from "../../state/o-state-worker-context.types.js";
import { runOStateWorkerOperation } from "../../state/o-state-worker-store.js";
import { listActiveCronJobIds } from "../active-jobs.js";
import { runCronRuntimeMutation } from "../service/runtime-mutation.js";
import type { CronRunHistoryWrite } from "./run-history.types.js";

export type CronRunHistorySource = {
  context: OStateWorkerContext;
  storeKey: string;
  defaultAgentId?: string;
};

export async function maintainCronRunHistory(
  context: OStateWorkerContext,
  assertCurrent: () => void,
): Promise<{ nextSweepAtMs: number | null }> {
  let nextSweepAtMs: number | null = null;
  await runCronRuntimeMutation({
    context,
    type: "cron.maintainHistory",
    input: {},
    assertCurrent,
    snapshot: {
      nowMs: Date.now(),
      protectedJobIds: listActiveCronJobIds(),
    },
    publish(outcome) {
      nextSweepAtMs = outcome.nextSweepAtMs;
    },
  });
  return { nextSweepAtMs };
}

export async function recordCronRun(
  input: CronRunHistoryWrite,
  source?: CronRunHistorySource,
): Promise<void> {
  const context = source?.context ?? captureOStateWorkerContext();
  await runOStateWorkerOperation(context, (scope) =>
    scope.execute({ type: "cron.recordRun", input }),
  );
}
