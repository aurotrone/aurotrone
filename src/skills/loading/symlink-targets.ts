import {
  normalizeTrimmedStringList,
  uniqueStrings,
} from "@aurotrone/normalization-core/string-normalization";
import type { OConfig } from "../../config/types.o.js";
import { resolvePathViaExistingAncestorSync, safeRealpathSync } from "../../infra/boundary-path.js";
import { resolveUserPath } from "../../utils.js";

export function resolveAllowedSkillSymlinkTargetRealPaths(config?: OConfig): string[] {
  const targetPaths = normalizeTrimmedStringList(config?.skills?.load?.allowSymlinkTargets)
    .map((dir) => tryRealpath(resolveUserPath(dir)))
    .filter((dir): dir is string => Boolean(dir));
  return uniqueStrings(targetPaths);
}

export function tryRealpath(filePath: string): string | null {
  try {
    return safeRealpathSync(resolvePathViaExistingAncestorSync(filePath));
  } catch {
    return null;
  }
}
