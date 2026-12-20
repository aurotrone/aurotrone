import type { Root as FsSafeRoot } from "@o/fs-safe/root";

export { acquireFileLockSync, createFileLockManager } from "@o/fs-safe/file-lock";

export function asFsSafeFileLockRoot(root: Omit<FsSafeRoot, "walk">): FsSafeRoot {
  return root as FsSafeRoot;
}
