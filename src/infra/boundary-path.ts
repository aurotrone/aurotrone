import path from "node:path";
import { resolvePathViaExistingAncestorSync as resolvePathViaExistingAncestorSyncRaw } from "@o/fs-safe/advanced";
import { safeRealpathSync } from "@o/fs-safe/path";
import { runInDetachedAsyncContext } from "../shared/detached-async-context.js";
export { safeRealpathSync } from "@o/fs-safe/path";

export function resolvePathViaExistingAncestorSync(targetPath: string): string {
  return runInDetachedAsyncContext(() => resolvePathViaExistingAncestorSyncRaw(targetPath));
}

export function resolveRealpathOrAbsolute(value: string): string {
  return safeRealpathSync(value) ?? path.resolve(value);
}

export { resolveRootPath, resolveRootPathSync } from "@o/fs-safe/advanced";
