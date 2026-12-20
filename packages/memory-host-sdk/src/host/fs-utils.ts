import path from "node:path";

export { root } from "@o/fs-safe/root";
export { isPathInside } from "@o/fs-safe/path";
export { readRegularFile, statRegularFile } from "@o/fs-safe/advanced";
export { walkDirectory } from "@o/fs-safe/walk";

export function normalizeComparablePath(pathname: string): string {
  const resolved = path.resolve(pathname);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

export function isFileMissingError(
  err: unknown,
): err is NodeJS.ErrnoException & { code: "ENOENT" | "ENOTDIR" | "not-file" | "not-found" } {
  if (!err || typeof err !== "object" || !("code" in err)) {
    return false;
  }
  return (
    err.code === "ENOENT" ||
    err.code === "ENOTDIR" ||
    err.code === "not-file" ||
    err.code === "not-found"
  );
}
