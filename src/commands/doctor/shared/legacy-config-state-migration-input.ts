import { coerceConfig } from "../../../config/io.read-helpers.js";
import type { ConfigFileSnapshot } from "../../../config/types.js";
import type { OConfig } from "../../../config/types.o.js";
import { readPluginDoctorContracts } from "../../../plugins/doctor-contract-registry.js";
import { migrateLegacyConfig } from "./legacy-config-migrate.js";

type StateMigrationConfigInput = {
  cfg?: OConfig;
  pluginDoctorConfig?: OConfig;
  sourceConfigBeforeMigrations?: OConfig;
};

export async function resolveStateMigrationConfigInput(params: {
  snapshot: ConfigFileSnapshot;
  baseConfig: OConfig;
  postConvergenceConfig?: OConfig;
}): Promise<StateMigrationConfigInput | null> {
  const pluginDoctorConfig = (params.snapshot.sourceConfig ??
    params.snapshot.config ??
    params.snapshot.parsed) as OConfig | undefined;
  const sourceConfigBeforeMigrations =
    params.snapshot.sourceConfigBeforeMigrations ?? pluginDoctorConfig;
  const context = {
    sourceConfigBeforeMigrations,
    ...(pluginDoctorConfig ? { pluginDoctorConfig } : {}),
  };
  if (params.postConvergenceConfig) {
    return { cfg: params.postConvergenceConfig, ...context };
  }
  if (params.snapshot.valid) {
    return params.snapshot.legacyIssues.length > 0 && pluginDoctorConfig !== undefined
      ? { cfg: params.baseConfig, pluginDoctorConfig, sourceConfigBeforeMigrations }
      : { cfg: params.baseConfig, sourceConfigBeforeMigrations };
  }
  const migrationSource = pluginDoctorConfig ?? params.snapshot.parsed;
  if (params.snapshot.legacyIssues.length === 0 || migrationSource === undefined) {
    return null;
  }
  const migrated = migrateLegacyConfig(migrationSource, {
    sourceConfigBeforeMigrations: params.snapshot.sourceConfigBeforeMigrations,
    pluginCompatibility: await readPluginDoctorContracts({
      config: coerceConfig(migrationSource),
      surface: "configRepair",
    }),
  });
  if (!migrated.config || migrated.partiallyValid) {
    return {
      pluginDoctorConfig: (pluginDoctorConfig ?? migrationSource) as OConfig,
    };
  }
  return { cfg: migrated.config, ...context };
}
