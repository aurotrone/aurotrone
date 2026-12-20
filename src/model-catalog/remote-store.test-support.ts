import { withExistingOStateDatabaseReadOnly } from "../state/o-state-db-readonly.js";
import type { OStateDatabaseOptions } from "../state/o-state-db.js";
import { modelCatalogReadOperations } from "./remote-store.read.worker.js";

export function readRemoteModelCatalog(options: OStateDatabaseOptions = {}) {
  return withExistingOStateDatabaseReadOnly(
    ({ db }) => modelCatalogReadOperations["modelCatalog.remote.read"](undefined, db).row,
    options,
  );
}
