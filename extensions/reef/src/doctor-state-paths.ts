import os from "node:os";
import path from "node:path";
import { resolveUserPath } from "o/plugin-sdk/account-resolution";
import type { OConfig } from "o/plugin-sdk/config-contracts";
import { safeStat } from "o/plugin-sdk/path-existence-runtime";
import type { PluginDoctorStateMigration } from "o/plugin-sdk/runtime-doctor-migrations";
import { isRecord } from "o/plugin-sdk/string-coerce-runtime";

export const REEF_DURABLE_LEGACY_FILENAMES = [
  "keys.json",
  "identity.json",
  "setup-session.json",
  "audit.jsonl",
  "replay.jsonl",
  "reviews.json",
  "delivered.json",
] as const;

export function resolveLegacyReefStateDir(params: {
  config: OConfig;
  env: NodeJS.ProcessEnv;
  stateDir: string;
  homeDir?: string;
}): string {
  const reef = params.config.channels?.reef;
  const configured = isRecord(reef) && typeof reef.stateDir === "string" ? reef.stateDir : null;
  const defaultDir = resolveDefaultLegacyReefStateDir(params.homeDir);
  const configuredDir = configured ? resolveUserPath(configured, params.env) : null;
  if (configuredDir) {
    return configuredDir;
  }
  const relativeToActiveState = path.relative(path.resolve(params.stateDir), defaultDir);
  return relativeToActiveState === "" ||
    (!relativeToActiveState.startsWith(`..${path.sep}`) &&
      relativeToActiveState !== ".." &&
      !path.isAbsolute(relativeToActiveState))
    ? defaultDir
    : path.join(params.stateDir, "data", "reef");
}

function resolveDefaultLegacyReefStateDir(homeDir = os.homedir()): string {
  return path.join(homeDir, ".aurotrone", "data", "reef");
}

export const collectLegacyReefStateBackupResources: NonNullable<
  PluginDoctorStateMigration["collectBackupResources"]
> = (params) => [{ path: resolveLegacyReefStateDir(params), kind: "directory" }];

export async function legacyReefFileExists(filePath: string): Promise<boolean> {
  return (await safeStat(filePath))?.isFile() === true;
}

export async function listLegacyReefFiles(
  stateDir: string,
  filenames: readonly string[],
): Promise<string[]> {
  const entries = await Promise.all(
    filenames.map(async (filename) => ({
      filename,
      exists: await legacyReefFileExists(path.join(stateDir, filename)),
    })),
  );
  return entries.filter((entry) => entry.exists).map((entry) => entry.filename);
}
