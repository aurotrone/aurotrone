import { vi } from "vitest";
import { closeOStateDatabaseForTest } from "../../state/o-state-db.js";

export function cleanupUpdateCommandTest() {
  closeOStateDatabaseForTest();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
}
