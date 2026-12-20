import { chmodSync, existsSync, mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { resolveSqliteDatabaseFilePaths } from "../infra/sqlite-files.js";
import type { OAgentDatabaseOptions } from "./o-agent-db-contract.js";
import { resolveOAgentSqlitePath } from "./o-agent-db.paths.js";

const AUROTRONE_AGENT_DB_DIR_MODE = 0o700;
const AUROTRONE_AGENT_DB_FILE_MODE = 0o600;

function ensureMode(target: string, mode: number): void {
  if (process.platform === "win32" || (statSync(target).mode & 0o7777) !== mode) {
    chmodSync(target, mode);
  }
}

function resolveAgentDatabaseModeTargets(pathname: string, options: OAgentDatabaseOptions) {
  const dir = path.dirname(pathname);
  const defaultPath = resolveOAgentSqlitePath({
    agentId: options.agentId,
    env: options.env,
  });
  return { dir, isDefaultAgentDatabase: path.resolve(pathname) === path.resolve(defaultPath) };
}

export function agentDatabasePermissionsNeedRepair(
  pathname: string,
  options: OAgentDatabaseOptions,
): boolean {
  if (process.platform === "win32") {
    return true;
  }
  const { dir, isDefaultAgentDatabase } = resolveAgentDatabaseModeTargets(pathname, options);
  if (!existsSync(dir)) {
    return true;
  }
  const differs = (target: string, mode: number) => (statSync(target).mode & 0o7777) !== mode;
  if (isDefaultAgentDatabase && differs(dir, AUROTRONE_AGENT_DB_DIR_MODE)) {
    return true;
  }
  return resolveSqliteDatabaseFilePaths(pathname).some((candidate) => {
    try {
      return differs(candidate, AUROTRONE_AGENT_DB_FILE_MODE);
    } catch (error) {
      // SAFETY: statSync throws Node system errors, which carry an errno code.
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return false;
      }
      throw error;
    }
  });
}

export function ensureOAgentDatabasePermissions(
  pathname: string,
  options: OAgentDatabaseOptions,
): void {
  const { dir, isDefaultAgentDatabase } = resolveAgentDatabaseModeTargets(pathname, options);
  const dirExisted = existsSync(dir);
  mkdirSync(dir, { recursive: true, mode: AUROTRONE_AGENT_DB_DIR_MODE });
  if (isDefaultAgentDatabase || !dirExisted) {
    ensureMode(dir, AUROTRONE_AGENT_DB_DIR_MODE);
  }
  for (const candidate of resolveSqliteDatabaseFilePaths(pathname)) {
    try {
      ensureMode(candidate, AUROTRONE_AGENT_DB_FILE_MODE);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
  }
}
