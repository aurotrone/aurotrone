import type {
  OStateDatabaseOptions,
  OStateSchemaReadAdmission,
} from "../state/o-state-db-contract.js";
import { isStatePostgres } from "../state/o-state-db-engine.js";
import {
  withExistingOStateDatabaseArtifactPreservingReadOnly,
  withExistingOStateDatabaseCurrentReadOnly,
} from "../state/o-state-db-readonly.js";
import type { OStateReadOnlyDatabase } from "../state/o-state-read.types.js";
import { withEngineStoreAdmission } from "./database-engine/admission-scope.js";

export function withUpdateRunRead<T>(
  operation: (database: OStateReadOnlyDatabase) => T,
  options: OStateDatabaseOptions & { allowNativeRead?: true },
  schemaAdmission?: OStateSchemaReadAdmission,
): T | undefined {
  if (isStatePostgres()) {
    return withEngineStoreAdmission(() =>
      withExistingOStateDatabaseCurrentReadOnly(operation, options),
    );
  }
  const read = options.allowNativeRead
    ? withExistingOStateDatabaseCurrentReadOnly
    : withExistingOStateDatabaseArtifactPreservingReadOnly;
  return read(operation, options, schemaAdmission);
}
