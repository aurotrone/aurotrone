export {
  canAccess,
  canAccessSync,
  executableFileExists,
  executableFileExistsSync,
  lstatIfExists,
  pathEntryExists,
  readDirectoryEntriesSync,
  safeStat,
} from "../infra/path-existence.js";
export { hasNodeErrorCode, isNotFoundPathError, safeStatSync } from "@o/fs-safe/path";
