import type { RetainedWorkerTransactionAdmission } from "../infra/sqlite-worker-operation-settlement.js";
import type { OStateDatabaseReadAdmission } from "./o-state-db-async-lifecycle.js";
import { executeExistingOStateRead } from "./o-state-db-readonly.js";
import { captureOStateReadWorkerContext } from "./o-state-worker-context.js";
import {
  captureUserPreferenceRead,
  retainUserPreferenceRead,
} from "./user-preferences-publication.js";

type PinSnapshot = { sessionKeys: readonly string[]; isCurrent: () => boolean };
const snapshots = new WeakMap<OStateDatabaseReadAdmission, Promise<PinSnapshot>>();

export async function preparePersonalSessionPins(
  options: { path?: string; env?: NodeJS.ProcessEnv } = {},
) {
  const context = captureOStateReadWorkerContext(options);
  const key = context.admission;
  for (;;) {
    let pending = snapshots.get(key);
    if (!pending) {
      pending = (async (): Promise<PinSnapshot> => {
        const isCurrent = await captureUserPreferenceRead(context.admission);
        const reply = await executeExistingOStateRead(
          { path: context.admission.databasePath, env: context.environment },
          { type: "userPreferences.sessionPins" },
          { context, current: true },
        );
        return { sessionKeys: reply?.sessionKeys ?? [], isCurrent };
      })();
      snapshots.set(key, pending);
    }
    let snapshot: PinSnapshot;
    try {
      snapshot = await pending;
    } catch (error) {
      if (snapshots.get(key) === pending) {
        snapshots.delete(key);
      }
      throw error;
    }
    if (snapshots.get(key) !== pending) {
      continue;
    }
    if (!snapshot.isCurrent()) {
      snapshots.delete(key);
      continue;
    }
    const operations = new WeakSet<RetainedWorkerTransactionAdmission>();
    return {
      ...snapshot,
      retainOperation(operation: RetainedWorkerTransactionAdmission) {
        if (operations.has(operation)) {
          return;
        }
        retainUserPreferenceRead(context.admission, snapshot.isCurrent, operation);
        operations.add(operation);
      },
    };
  }
}
