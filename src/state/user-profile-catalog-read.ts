import { getODatabaseMaintenanceScope } from "./o-state-db-async-lifecycle.js";
import {
  executeExistingOStateRead,
  getActiveOStateDatabaseReadSnapshot,
} from "./o-state-db-readonly.js";
import { getExistingOStateSchemaPath } from "./o-state-db-schema-policy.js";
import type { OStateDatabaseOptions } from "./o-state-db.js";

const pendingReads = new Map<
  string,
  ReturnType<typeof executeExistingOStateRead<{ type: "userProfiles.catalog" }>>
>();

export function readUserProfileCatalogSnapshot(
  options: OStateDatabaseOptions,
  revision: { identityKey: string; profileRevision: number; bindingRevision: number },
) {
  const key =
    options.env ||
    options.database ||
    getODatabaseMaintenanceScope() ||
    getExistingOStateSchemaPath() ||
    getActiveOStateDatabaseReadSnapshot(options)
      ? undefined
      : JSON.stringify([revision.identityKey, revision.profileRevision, revision.bindingRevision]);
  let pending = key && pendingReads.get(key);
  if (!pending) {
    pending = executeExistingOStateRead(
      options,
      { type: "userProfiles.catalog" },
      { current: true },
    ).finally(() => {
      if (key) {
        pendingReads.delete(key);
      }
    });
    if (key) {
      pendingReads.set(key, pending);
    }
  }
  return pending;
}
