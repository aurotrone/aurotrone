import type { OConfigWithLegacyRoster } from "../config/legacy.roster.js";
import type { OConfig } from "../config/types.o.js";
import type { PreparedLegacySessionSurfaces } from "../plugins/legacy-session-surfaces.types.js";
import type { PreparedAgentDatabaseMigrationDiscovery } from "./state-migrations.media-persistence-targets.js";
import type {
  LegacyStateMigrationInvocationPurpose,
  LegacyStateMigrationStepReceipt,
  MigrationLogger,
} from "./state-migrations.types.js";

export type AutoMigrateLegacyStateParams = {
  cfg: OConfigWithLegacyRoster;
  sourceConfigBeforeMigrations?: OConfigWithLegacyRoster;
  invocationPurpose?: LegacyStateMigrationInvocationPurpose;
  integrityCheck?: "quick" | "full";
  inspectedSessionEntryPaths?: readonly string[];
  agentDatabaseMigrationDiscovery?: PreparedAgentDatabaseMigrationDiscovery;
  pluginDoctorConfig?: OConfig;
  configIncludedPaths?: readonly string[];
  env?: NodeJS.ProcessEnv;
  homedir?: () => string;
  log?: MigrationLogger;
  now?: () => number;
  doctorOnlyStateMigrations?: boolean;
  skipCorruptAgentStores?: boolean;
  legacySessionSurfaces?: PreparedLegacySessionSurfaces;
  onStepReceipt?: (receipt: LegacyStateMigrationStepReceipt) => void;
  beforeWorkspaceStateMigration?: (config: OConfig) => Promise<void>;
};
