import { afterEach, beforeEach, vi } from "vitest";
import { useAutoCleanupTempDirTracker } from "../../../../test/helpers/temp-dir.js";
import { resolvePreferredOTmpDir } from "../../../infra/tmp-o-dir.js";
import {
  closeOStateDatabaseAsync,
  closeOStateDatabaseForTest,
  openOStateDatabase,
  type OStateDatabase,
} from "../../../state/o-state-db.js";
import { subagentRuns } from "../registry/subagent-registry-memory.js";
import { admitCompletionFixtureDatabase } from "./subagent-completion-admission.test-helpers.js";

export function useCompletionDatabase(prefix: string, closed?: () => void) {
  let database: OStateDatabase;
  const tempDirs = useAutoCleanupTempDirTracker(afterEach);
  beforeEach(async () => {
    vi.stubEnv("AUROTRONE_STATE_DIR", tempDirs.make(prefix, resolvePreferredOTmpDir()));
    database = openOStateDatabase();
    await admitCompletionFixtureDatabase();
  });
  afterEach(async () => {
    await closeOStateDatabaseAsync();
    closed?.();
    subagentRuns.clear();
    closeOStateDatabaseForTest();
    vi.unstubAllEnvs();
  });
  return {
    get value() {
      return database;
    },
    set value(opened: OStateDatabase) {
      database = opened;
    },
  };
}
