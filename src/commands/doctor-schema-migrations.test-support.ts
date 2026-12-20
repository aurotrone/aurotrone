import { createODatabaseMaintenanceScope } from "../state/o-state-db-async-lifecycle.js";

export async function withMaintenance<T>(run: () => Promise<T>) {
  const maintenance = createODatabaseMaintenanceScope({
    schemaMaintenance: true,
    assertOwnerCurrent: () => {},
  });
  try {
    return await maintenance.run(run);
  } finally {
    await maintenance.close();
  }
}
