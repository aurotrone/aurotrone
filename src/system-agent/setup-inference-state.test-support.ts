import { vi } from "vitest";
import { closeOAgentDatabasesForTest } from "../state/o-agent-db.js";
import {
  closeOStateDatabaseAsync,
  closeOStateDatabaseForTest,
} from "../state/o-state-db.js";
import { tempDirs } from "./setup-inference-activate.test-support.js";

export async function resetSetupInferenceState() {
  closeOAgentDatabasesForTest();
  await closeOStateDatabaseAsync();
  closeOStateDatabaseForTest();
  tempDirs.cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
}
