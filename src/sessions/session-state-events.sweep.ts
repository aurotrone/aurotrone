import { withSessionEntryReadOnlyInWorker } from "../config/sessions/session-entry-read-runtime.js";
import { preparePhysicalSessionStorePath } from "../config/sessions/session-store-path.js";
import { prepareSystemEventStorePath } from "../infra/system-event-ownership.js";
import { createSubsystemLogger } from "../logging/subsystem.js";
import { groupPluginRecords as groupRecords } from "../plugins/record-groups.js";
import { executeExistingOStateRead } from "../state/o-state-db-readonly.js";
import type { OStateDatabaseOptions } from "../state/o-state-db.js";
import { captureOStateWorkerContext } from "../state/o-state-worker-context.js";
import { runSessionWatchOperation } from "./session-state-events.operation.js";
import { pruneSessionStateEvents } from "./session-state-events.prune.js";
import type { SessionStateSweepAddress } from "./session-state-events.types.js";
import { enqueueSessionStateNotice } from "./session-state-notices.js";

const log = createSubsystemLogger("sessions/state-events");

export async function sweepSessionStateWatchNotices(
  options: OStateDatabaseOptions & { now?: number } = {},
): Promise<void> {
  try {
    const context = captureOStateWorkerContext(options);
    const now = options.now ?? Date.now();
    const result = await executeExistingOStateRead(
      { path: context.admission.databasePath, env: context.initializationEnvironment },
      { type: "sessionState.pendingNotices", input: undefined },
      { context },
    );
    context.admission.assertCurrent();
    const watchers = groupRecords(result?.cursors ?? [], (cursor) => cursor.watcherSessionKey);
    const cursors: SessionStateSweepAddress[] = [];
    for (const [sessionKey, addresses] of watchers) {
      const storePath = await prepareSystemEventStorePath(sessionKey);
      const input = {
        sessionKey,
        env: context.initializationEnvironment,
        storePath:
          storePath ??
          (await preparePhysicalSessionStorePath({
            sessionKey,
            env: context.initializationEnvironment,
          })),
      };
      const exists = await withSessionEntryReadOnlyInWorker(
        input,
        () => context.admission.assertCurrent(),
        async (read) => read.ok && Boolean(read.value),
      );
      if (exists) {
        cursors.push(...addresses);
      }
    }
    if (cursors.length > 0) {
      await runSessionWatchOperation(
        context,
        async (scope) => {
          const notices = await scope.execute({
            type: "sessionState.sweep",
            input: { cursors, now },
          });
          for (const notice of notices) {
            enqueueSessionStateNotice({ ...notice, queueOnly: true });
          }
        },
        () => context.admission.assertCurrent(),
      );
    }
    await pruneSessionStateEvents({ context, now, force: true });
  } catch (error) {
    log.warn(`failed to sweep session state notices: ${String(error)}`);
  }
}
