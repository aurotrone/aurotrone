import { createSqliteWorkerWriteAdmission } from "../infra/sqlite-worker-store.js";
import type { StateSchemaPublicationBlocker } from "./o-state-schema-publication.js";
import { captureOStateWorkerContext } from "./o-state-worker-context.js";
import { runOStateWorkerOperation } from "./o-state-worker-store.js";

export function reconcileOStateSchemaPublicationAsync(
  options: { path?: string; env?: NodeJS.ProcessEnv; signal?: AbortSignal } = {},
): Promise<StateSchemaPublicationBlocker | undefined> {
  const context = captureOStateWorkerContext(options);
  return runOStateWorkerOperation(
    context,
    (scope) => scope.execute({ type: "database.publishSchema", input: undefined }),
    {
      existingOnly: true,
      signal: options.signal,
      createAdmission: createSqliteWorkerWriteAdmission(context.admission.assertCurrent, [
        context.admission.databasePath,
      ]),
    },
  );
}
