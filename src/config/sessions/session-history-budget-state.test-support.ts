import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, vi } from "vitest";
import { resetAgentRunRegistryForTest } from "../../infra/agent-run-registry.js";
import * as tmpDirOwner from "../../infra/tmp-o-dir.js";
import {
  closeOAgentDatabasesAsync,
  closeOAgentDatabasesForTest,
} from "../../state/o-agent-db.js";
import {
  createOTestState,
  type OTestState,
} from "../../test-utils/o-test-state.js";
import { enforceSqliteSessionHistoryDiskBudget } from "./session-history-eviction.js";

export function installHistoryBudgetState(
  prefix: string,
  setup: (state: OTestState, tempDir: string, storePath: string) => void,
  overrideTmp = true,
) {
  let state: OTestState;
  let storePath: string;
  beforeEach(async () => {
    state = await createOTestState({ prefix, layout: "state-only" });
    if (overrideTmp) {
      vi.spyOn(tmpDirOwner, "resolvePreferredOTmpDir").mockReturnValue(state.root);
    }
    const tempDir = state.sessionsDir();
    fs.mkdirSync(tempDir, { recursive: true });
    storePath = path.join(tempDir, "sessions.json");
    setup(state, tempDir, storePath);
  });
  afterEach(async () => {
    resetAgentRunRegistryForTest();
    vi.restoreAllMocks();
    await enforceSqliteSessionHistoryDiskBudget({
      storePath,
      mode: "warn",
      maintenance: { maxDiskBytes: null, highWaterBytes: null },
    });
    await closeOAgentDatabasesAsync();
    closeOAgentDatabasesForTest();
    await state.cleanup();
  });
}
