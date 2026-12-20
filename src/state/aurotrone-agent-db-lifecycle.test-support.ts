import { afterEach } from "vitest";
import { createTempDirTracker } from "../../test/helpers/temp-dir.js";
import {
  closeOAgentDatabasesAsync,
  closeOAgentDatabasesForTest,
} from "./o-agent-db-lifecycle.js";
import {
  closeOStateDatabaseAsync,
  closeOStateDatabaseForTest,
} from "./o-state-db.js";

export function useAgentDatabaseDirectories(beforeClose: () => void | Promise<void> = () => {}) {
  const directories = createTempDirTracker();
  afterEach(async () => {
    await beforeClose();
    await closeOAgentDatabasesAsync();
    closeOAgentDatabasesForTest();
    await closeOStateDatabaseAsync();
    closeOStateDatabaseForTest();
    directories.cleanup();
  });
  return directories;
}
