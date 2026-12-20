import { executeExistingOStateRead } from "../../state/o-state-db-readonly.js";
import { captureOStateWorkerContext } from "../../state/o-state-worker-context.js";
import { runOStateWorkerOperation } from "../../state/o-state-worker-store.js";
import type { CronQuarantinedJob, QuarantinedCronConfigJob } from "../types-shared.js";
import { prepareMutableCronStoreKey, resolveCronStoreKeyAsync } from "./paths.js";
import { prepareCronQuarantineRegistration } from "./quarantine.kernel.js";

export async function loadCronQuarantinedJobs(
  storePath: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<CronQuarantinedJob[]> {
  const context = captureOStateWorkerContext({ env });
  const storeKey = await resolveCronStoreKeyAsync(storePath, env, context);
  const reply = await executeExistingOStateRead(
    { env: context.environment, path: context.admission.databasePath },
    { type: "cron.quarantine", storeKey },
    { context, current: true },
  );
  return reply?.entries ?? [];
}

export async function saveCronQuarantinedJobs(params: {
  storePath: string;
  entries: readonly (QuarantinedCronConfigJob | CronQuarantinedJob)[];
  nowMs: number;
}): Promise<void> {
  if (params.entries.length === 0) {
    return;
  }
  const context = captureOStateWorkerContext();
  const captured = structuredClone(params);
  const storeKey = await prepareMutableCronStoreKey(captured.storePath, context);
  const input = prepareCronQuarantineRegistration({ ...captured, storePath: storeKey });
  const assertCurrent = () => {
    context.admission.assertCurrent();
    context.maintenanceScope?.assertAdmission();
  };
  await runOStateWorkerOperation(context, (scope) => {
    assertCurrent();
    return scope.execute({ type: "cron.registerQuarantine", input });
  });
  assertCurrent();
}
