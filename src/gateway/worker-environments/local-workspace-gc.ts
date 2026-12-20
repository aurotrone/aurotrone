import { executeExistingOStateRead } from "../../state/o-state-db-readonly.js";
import { captureOStateWorkerContext } from "../../state/o-state-worker-context.js";
import { runOStateWorkerOperation } from "../../state/o-state-worker-store.js";
import { LOCAL_WORKSPACE_CONTENT_BATCH } from "./local-workspace-cas.js";

export async function sweepLocalWorkspaceManifests(params: {
  signal: AbortSignal;
  assertCurrent: () => void;
  env?: NodeJS.ProcessEnv;
}): Promise<void> {
  const context = captureOStateWorkerContext({ env: params.env });
  const assertCurrent = () => {
    params.signal.throwIfAborted();
    params.assertCurrent();
  };
  assertCurrent();
  const epoch = await runOStateWorkerOperation(
    context,
    (scope) =>
      scope.execute({
        type: "localWorkspace.beginSweep",
        input: {},
      }),
    { assertCurrent },
  );
  assertCurrent();
  if (epoch === null) {
    return;
  }
  const reply = await executeExistingOStateRead(
    { path: context.admission.databasePath, env: context.environment },
    { type: "localWorkspace.sweepCandidates", input: { epoch } },
    { context, current: true, live: true, signal: params.signal },
  );
  assertCurrent();
  if (!reply) {
    return;
  }
  const { packs, paths } = reply.candidates;
  for (
    let offset = 0;
    offset < Math.max(packs.length, paths.length);
    offset += LOCAL_WORKSPACE_CONTENT_BATCH
  ) {
    await runOStateWorkerOperation(
      context,
      (scope) =>
        scope.execute({
          type: "localWorkspace.sweepBatch",
          input: {
            epoch,
            batch: {
              packs: packs.slice(offset, offset + LOCAL_WORKSPACE_CONTENT_BATCH),
              paths: paths.slice(offset, offset + LOCAL_WORKSPACE_CONTENT_BATCH),
            },
          },
        }),
      { assertCurrent },
    );
    assertCurrent();
  }
  await runOStateWorkerOperation(
    context,
    (scope) => scope.execute({ type: "localWorkspace.finishSweep", input: { epoch } }),
    { assertCurrent },
  );
}
