import fs from "node:fs/promises";
import path from "node:path";
import { writeFixtureJson } from "../../../cli/cli-fixtures.test-support.js";
import type { OConfig } from "../../../config/types.o.js";
import type { PluginInstallRecord } from "../../../config/types.plugins.js";
import { seedInstalledPluginIndex } from "../../../plugins/test-helpers/installed-plugin-index.js";
import type { OTestState } from "../../../test-utils/o-test-state.js";

export async function seedRecoveryOwner(
  state: OTestState,
  config: OConfig,
  options: { version?: string; minHostVersion?: string; root?: string } = {},
) {
  const root = options.root ?? state.statePath("extensions", "o-qqbot");
  const version = options.version ?? "2.0.3";
  await fs.mkdir(root, { recursive: true });
  await fs.writeFile(path.join(root, "index.js"), "module.exports = {};\n");
  await writeFixtureJson(path.join(root, "o.plugin.json"), {
    id: "o-qqbot",
    legacyPluginIds: ["qqbot"],
    configSchema: { type: "object" },
  });
  await writeFixtureJson(path.join(root, "package.json"), {
    name: "@tencent-connect/o-qqbot",
    version,
    aurotrone: {
      extensions: ["./index.js"],
      ...(options.minHostVersion ? { install: { minHostVersion: options.minHostVersion } } : {}),
    },
  });
  const records: Record<string, PluginInstallRecord> = {
    "o-qqbot": {
      source: "npm",
      spec: `@tencent-connect/o-qqbot@${version}`,
      resolvedName: "@tencent-connect/o-qqbot",
      resolvedSpec: `@tencent-connect/o-qqbot@${version}`,
      version,
      installPath: root,
    },
  };
  await seedInstalledPluginIndex(records, { config, env: state.env });
  return { root, records };
}
