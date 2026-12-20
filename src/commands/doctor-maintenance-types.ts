import type { OConfig } from "../config/types.o.js";
import type { UpdateDatabaseGenerations } from "../infra/update-database-generations.js";
import type { UpdateRecoveryFence } from "../infra/update-run-recovery-types.js";
import type { RuntimeEnv } from "../runtime.js";
import type { DoctorOptions } from "./doctor-prompter.js";

export type DoctorConfigWriter = (nextConfig: OConfig) => Promise<OConfig>;

export type DoctorMaintenanceParams = {
  options: DoctorOptions;
  env?: NodeJS.ProcessEnv;
  waitForMaintenance?: boolean;
  /** Explicit Doctor's live integrity scope; automatic callers omit it and never scan. */
  integrityCheck?: "quick" | "full";
  interactiveRepair?: boolean;
  root: string | null;
  runtime: RuntimeEnv;
  runId?: string;
  assertCurrent?: () => void;
  legacyPostCore?: { createdAtMs: number; fence: UpdateRecoveryFence };
  lendPolicyCustody?: import("../infra/update-doctor-result.js").UpdateDoctorWriteAuthority["lendPolicyCustody"];
  databaseGenerations?: UpdateDatabaseGenerations;
  databaseWriteCapture?: import("../infra/update-doctor-result.js").UpdateDoctorWriteAuthority["databaseWriteCapture"];
  databasePluginOwners?: import("../infra/database-engine/port-descriptor.js").DatabasePortPluginOwners;
  reportStoppedService?: boolean;
  serviceInspectionDeadlineAtMs?: number;
  beforeStateMutation?: (context: { env: NodeJS.ProcessEnv; signal: AbortSignal }) => Promise<void>;
};
