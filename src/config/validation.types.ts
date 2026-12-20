import type { PluginManifestRegistry } from "../plugins/manifest-registry.types.js";
import type { ConfigValidationIssue, OConfig } from "./types.o.js";

export type ValidateConfigWithPluginsResult =
  | {
      ok: true;
      config: OConfig;
      warnings: ConfigValidationIssue[];
      strictIssues?: ConfigValidationIssue[];
    }
  | { ok: false; issues: ConfigValidationIssue[]; warnings: ConfigValidationIssue[] };

export type PreparedConfigValidationPluginMetadata = {
  manifestRegistry: PluginManifestRegistry;
  installedPluginRecordIds: ReadonlySet<string>;
};
