import fs from "node:fs/promises";
import { closeOStateDatabaseByPathAsync } from "../state/o-state-db-cache.js";
import { resolveOStateSqlitePath } from "../state/o-state-db.paths.js";

export async function removeBundledDiscoveryStateRoot(stateDir: string): Promise<void> {
  await closeOStateDatabaseByPathAsync(
    resolveOStateSqlitePath({ AUROTRONE_STATE_DIR: stateDir } as NodeJS.ProcessEnv),
  );
  await fs.rm(stateDir, { recursive: true, force: true });
}
