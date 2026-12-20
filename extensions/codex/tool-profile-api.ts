import type { OConfig } from "o/plugin-sdk/core";
import { resolvePluginConfigObject } from "o/plugin-sdk/plugin-config-runtime";
import { readCodexPluginConfig } from "./src/app-server/config-parsing.js";
import {
  codexDynamicToolExclusions,
  normalizeCodexDynamicToolName,
} from "./src/app-server/dynamic-tool-profile.js";

export function filterDynamicToolNames(names: readonly string[], config: OConfig): string[] {
  const excludes = codexDynamicToolExclusions(
    readCodexPluginConfig(resolvePluginConfigObject(config, "codex")),
  );
  return names.filter((name) => !excludes.has(normalizeCodexDynamicToolName(name)));
}
