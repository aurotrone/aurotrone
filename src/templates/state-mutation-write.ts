import { withWorkspaceStatePublication } from "../agents/workspace-state-publication.js";
import { createSqliteWorkerOperationAdmission } from "../infra/sqlite-worker-operation-admission.js";
import { withOStateLeasesWorkerAdmission } from "../state/o-state-lease-worker-owner.js";
import { captureOStateWorkerContext } from "../state/o-state-worker-context.js";
import { runOStateWorkerOperation } from "../state/o-state-worker-store.js";
import type { TemplateAddStateWorkerOperations } from "./add-state-worker-contract.js";
import type { TemplateMutationStateOptions } from "./state-mutation-options.js";

export type { TemplateMutationStateOptions } from "./state-mutation-options.js";

export async function executeTemplateMutationStateCommand<
  Key extends keyof TemplateAddStateWorkerOperations,
>(
  options: TemplateMutationStateOptions,
  command: { type: Key; input: Omit<TemplateAddStateWorkerOperations[Key]["input"], "leases"> },
): Promise<TemplateAddStateWorkerOperations[Key]["output"]> {
  if (options.database) {
    throw new Error("Worker-mode Template lifecycle cannot use a caller-owned database handle.");
  }
  const context = options.leaseSet?.context ?? captureOStateWorkerContext(options);
  const assertCurrent = options.assertCurrent;
  await options.prepareEffect?.();
  if (options.leaseSet) {
    return withOStateLeasesWorkerAdmission(
      options.leaseSet.leases,
      context,
      (admission) =>
        runOStateWorkerOperation(
          context,
          (scope) =>
            scope.execute({
              ...command,
              input: { ...command.input, leases: admission.identities },
            }),
          {
            assertCurrent: admission.assertCurrent,
            createAdmission: withWorkspaceStatePublication(context, admission.createAdmission),
          },
        ),
      { assertCurrent: () => assertCurrent?.() },
    );
  }
  return runOStateWorkerOperation(context, (scope) => scope.execute(command), {
    assertCurrent,
    createAdmission: withWorkspaceStatePublication(context, () => ({
      nativeLocations: [context.admission.databasePath],
      admission: createSqliteWorkerOperationAdmission((request, grant) => {
        if (request.stage !== "transaction" && request.stage !== "commit") {
          throw new Error("Template lifecycle state writes require transaction admission.");
        }
        context.admission.assertCurrent();
        assertCurrent?.();
        grant();
      }),
    })),
  });
}
