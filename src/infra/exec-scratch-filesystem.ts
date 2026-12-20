import path from "node:path";
import { FsSafeError } from "@aurotrone/fs-safe/errors";
import { root as openRoot } from "@aurotrone/fs-safe/root";
import { hasErrnoCode } from "./errno.js";
import { resolvePreferredOTmpDir } from "./tmp-o-dir.js";

export async function prepareExecScratchDirectory(
  workspaceDir: string,
  fallback: { preferredDir: string; stateDir: string },
): Promise<string> {
  const root = await openRoot(workspaceDir, { symlinks: "reject" });
  try {
    await root.mkdir(".aurotrone/tmp");
  } catch (error) {
    if (error instanceof FsSafeError && error.code !== "path-alias") {
      throw error;
    }
    const cause = error instanceof FsSafeError ? error.cause : error;
    if (!hasErrnoCode(cause, "EACCES") && !hasErrnoCode(cause, "EROFS")) {
      throw error;
    }
    return resolvePreferredOTmpDir(fallback);
  }
  return path.join(root.rootReal, ".aurotrone", "tmp");
}
