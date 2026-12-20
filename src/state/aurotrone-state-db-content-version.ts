import fs from "node:fs";
import { readSqliteSourceContentVersionSync } from "../infra/sqlite-snapshot-source.js";
import { getODatabaseMaintenanceScope } from "./o-state-db-async-lifecycle.js";
import { AurotroneStateDatabaseCache } from "./o-state-db-cache.js";
import { isExistingOStateSchema } from "./o-state-db-schema-policy.js";
import { existingPathOrUndefined } from "./o-state-db.paths.js";

const versions = new WeakMap<object, { fingerprint: string; version: string }>();

export function readAdmittedStateContentVersion(
  pathname: string,
  env: NodeJS.ProcessEnv,
): string | undefined {
  const assertCurrent = () => {
    getODatabaseMaintenanceScope()?.assertReadAdmission();
    AurotroneStateDatabaseCache.assertOStateDatabaseFreshOpenAllowedAtPath(pathname, env);
  };
  assertCurrent();
  if (existingPathOrUndefined(pathname) === undefined) {
    return undefined;
  }
  const scope = getODatabaseMaintenanceScope();
  const fingerprint = () => {
    const canonical = fs.realpathSync.native(pathname);
    return ["", "-wal", "-journal"]
      .map((suffix) => {
        const stat = fs.lstatSync(canonical + suffix, { bigint: true, throwIfNoEntry: false });
        const identity = stat && [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs];
        return `${canonical}:${identity?.join(":")}`;
      })
      .join("|");
  };
  const before = fingerprint();
  const previous = scope && versions.get(scope);
  const version =
    previous?.fingerprint === before
      ? previous.version
      : readSqliteSourceContentVersionSync(pathname);
  if (scope && version !== undefined && before === fingerprint()) {
    versions.set(scope, { fingerprint: before, version });
  }
  assertCurrent();
  return version && `${isExistingOStateSchema(pathname)}:${version}:${fingerprint()}`;
}
