import { createSqliteWorkerWriteAdmission } from "../../infra/sqlite-worker-store.js";
import type { OStateWorkerContext } from "../../state/o-state-worker-context.types.js";

export function secretStoreWriteAdmission(
  context: OStateWorkerContext,
  assertCallerCurrent?: () => void,
) {
  const assertCurrent = () => {
    context.admission.assertCurrent();
    assertCallerCurrent?.();
  };
  return {
    assertCurrent,
    createAdmission: createSqliteWorkerWriteAdmission(assertCurrent, [
      context.admission.databasePath,
    ]),
  };
}
