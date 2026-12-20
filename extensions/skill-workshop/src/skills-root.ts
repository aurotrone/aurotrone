import path from "node:path";
import type { OConfig } from "o/plugin-sdk/config-contracts";
import { resolveSkillsRoot } from "o/plugin-sdk/skill-authoring-runtime";

export function resolveWorkshopSkillsDir(config: OConfig, agentId: string): string {
  return resolveSkillsRoot({ config, agentId });
}

export const WORKSHOP_DRAFTS_DIR = ".drafts";

export function resolveWorkshopDraftsDir(config: OConfig, agentId: string): string {
  return path.join(resolveWorkshopSkillsDir(config, agentId), WORKSHOP_DRAFTS_DIR);
}
