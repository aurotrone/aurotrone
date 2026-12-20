import type { EngineConnection } from "../infra/sql-connection.js";
import {
  withExistingOStateDatabaseArtifactPreservingReadOnly,
  withExistingOStateDatabaseReadOnly,
} from "../state/o-state-db-readonly.js";
import {
  INSTALLED_PLUGIN_INDEX_STATE_KEY,
  readPluginMetadataStateRowsInDatabase,
  type PluginMetadataStateKey,
  type PluginMetadataStateRow,
  type PluginMetadataStateSelector,
} from "./plugin-metadata-state.kernel.js";

export {
  INSTALLED_PLUGIN_INDEX_STATE_KEY,
  type PluginMetadataStateKey,
  type PluginMetadataStateRow,
  type PluginMetadataStateSelector,
} from "./plugin-metadata-state.kernel.js";

export function readPluginMetadataStateRowSync(
  selector: PluginMetadataStateSelector,
  databaseOptions: Parameters<typeof withExistingOStateDatabaseReadOnly>[1],
  artifactPreservingReadOnly = false,
): { value_json: string } | undefined {
  const row = readPluginMetadataStateRowsSync(
    [
      selector === "installed-index"
        ? INSTALLED_PLUGIN_INDEX_STATE_KEY
        : "plugins.bundledDiscovery",
    ],
    databaseOptions,
    artifactPreservingReadOnly,
  )[0];
  return row ? { value_json: row.value_json } : undefined;
}

export function readPluginMetadataStateRowsSync(
  stateKeys: readonly PluginMetadataStateKey[],
  databaseOptions: Parameters<typeof withExistingOStateDatabaseReadOnly>[1],
  artifactPreservingReadOnly = false,
): PluginMetadataStateRow[] {
  const read = ({ db }: { db: EngineConnection }) =>
    readPluginMetadataStateRowsInDatabase(db, stateKeys);
  return (
    (artifactPreservingReadOnly
      ? withExistingOStateDatabaseArtifactPreservingReadOnly(read, databaseOptions)
      : withExistingOStateDatabaseReadOnly(read, databaseOptions)) ?? []
  );
}
