import type { SqliteWorkerStateContext } from "../infra/sqlite-worker-state-context.js";
import type {
  ODatabaseMaintenanceScope,
  OStateDatabaseReadAdmission,
} from "./o-state-db-async-lifecycle.js";

export type OStateWorkerContext = Omit<SqliteWorkerStateContext, "environment"> & {
  environment: {
    AUROTRONE_STATE_DIR: string;
    AUROTRONE_SUPERVISOR_MODE?: "external";
  };
  admission: OStateDatabaseReadAdmission;
  assertPublicationCurrent?: () => void;
  runInCapturedSchemaScope?: <T>(operation: () => T) => T;
  maintenanceScope?: ODatabaseMaintenanceScope;
};
