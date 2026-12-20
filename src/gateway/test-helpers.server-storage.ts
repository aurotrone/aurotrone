import fs from "node:fs/promises";
import path from "node:path";
import { memorySessionActorOwners } from "../config/sessions/session-actor-memory-owner.js";
import { isPathInside } from "../infra/path-guards.js";
import {
  closeOAgentDatabasesAsync,
  closeOAgentDatabasesForTest,
} from "../state/o-agent-db.js";
import { drainOAgentWriteQueuesForTest } from "../state/o-agent-write-admission.test-support.js";
import { closeOStateDatabaseByPathAsync } from "../state/o-state-db.js";
import { resolveOStateSqlitePath } from "../state/o-state-db.paths.js";

export async function closeGatewayTestHomeDatabases(home: string): Promise<void> {
  await drainOAgentWriteQueuesForTest();
  for (const owner of memorySessionActorOwners.list()) {
    if (isPathInside(home, owner.path)) {
      memorySessionActorOwners.closeDatabase(owner);
    }
  }
  await closeOAgentDatabasesAsync(home);
  closeOAgentDatabasesForTest(home);
  await closeOStateDatabaseByPathAsync(
    resolveOStateSqlitePath({ AUROTRONE_STATE_DIR: path.join(home, ".aurotrone") }),
  );
}

export async function recreateGatewayTestStateDir(home: string, stateDir: string): Promise<void> {
  await closeGatewayTestHomeDatabases(home);
  await fs.rm(stateDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 });
  await fs.mkdir(stateDir, { recursive: true, mode: 0o700 });
}
