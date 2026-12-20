import {
  captureODatabaseMaintenanceResource,
  getODatabaseMaintenanceScope,
} from "../state/o-state-db-async-lifecycle.js";
import { resolveOStateSqlitePath } from "../state/o-state-db.paths.js";

export async function runDoctorAgentWorker(
  env: NodeJS.ProcessEnv,
  agentId: string,
  operation: (assertCurrent: () => void) => Promise<void>,
  assertRepair?: () => void,
) {
  const scope = getODatabaseMaintenanceScope();
  const pathname = resolveOStateSqlitePath(env);
  const assertCurrent = () => {
    assertRepair?.();
    scope?.assertAdmission();
    scope?.assertDatabaseAccess(pathname);
  };
  assertCurrent();
  if (!scope) {
    return operation(assertCurrent);
  }
  const resource = { agentId, pathname };
  scope.own(resource, "agent-resources", () => {});
  const owner = captureODatabaseMaintenanceResource(resource, scope);
  await owner.runWorker(() =>
    operation(() => {
      owner.assertCurrent();
      assertCurrent();
    }),
  );
}
