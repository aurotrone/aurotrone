import { assertOStateDatabaseOwner } from "../state/o-state-db-maintenance.js";
import {
  withExistingOStateDatabaseArtifactPreservingReadOnly,
  withExistingOStateDatabaseReadOnly,
} from "../state/o-state-db-readonly.js";
import type { WorkerOperationContext } from "../state/worker-operation-registry.js";
import { readTemplateInstallSchemaVersionRows } from "./provenance-runtime-read.kernel.js";

export const templateInstallSchemaOperations = {
  "templates.install-schema-versions": (
    input: { artifactPreservingReadOnly: boolean },
    context: WorkerOperationContext,
  ) => {
    const read = input.artifactPreservingReadOnly
      ? withExistingOStateDatabaseArtifactPreservingReadOnly
      : withExistingOStateDatabaseReadOnly;
    return read(({ db, path: pathname }) => {
      assertOStateDatabaseOwner(db, { pathname });
      return readTemplateInstallSchemaVersionRows(db);
    }, context.stateOptions());
  },
};
