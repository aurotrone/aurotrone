import type { OConfig } from "../../config/types.o.js";
import { resolveAgentSkillsRoot } from "../loading/skill-paths.js";

export function workshopPluginConfig(
  settings: Record<string, unknown>,
  base: OConfig = {},
): OConfig {
  return {
    ...base,
    plugins: {
      ...base.plugins,
      entries: { ...base.plugins?.entries, "skill-workshop": { config: settings } },
    },
    meta: { ...base.meta, migrations: { ...base.meta?.migrations, skillWorkshopPlugin: true } },
  };
}

export function resolveWorkshopSkillsDir(
  config: OConfig,
  agentId: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  return resolveAgentSkillsRoot({ config, agentId, dirName: "workshop-skills", env });
}
