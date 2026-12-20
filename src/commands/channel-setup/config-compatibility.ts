import type { ChannelId } from "../../channels/plugins/types.public.js";
import type { OConfig } from "../../config/types.o.js";
import { resolveOfficialExternalChannelCompatibilityMigration } from "../../plugins/official-external-plugin-catalog.js";
import { LEGACY_CONFIG_MIGRATIONS } from "../doctor/shared/legacy-config-migrations.js";

export function normalizeExternalChannelSetupConfig(params: {
  cfg: OConfig;
  channel: ChannelId;
}): OConfig {
  const migrationId = resolveOfficialExternalChannelCompatibilityMigration(params.channel);
  if (!migrationId) {
    return params.cfg;
  }
  const migration = LEGACY_CONFIG_MIGRATIONS.find((candidate) => candidate.id === migrationId);
  if (!migration) {
    throw new Error(
      `Official external channel ${params.channel} references unknown compatibility migration ${migrationId}`,
    );
  }

  const next = structuredClone(params.cfg) as OConfig;
  migration.apply(next as Record<string, unknown>, []);
  return next;
}
