import { afterEach, vi } from "vitest";
import { useAutoCleanupTempDirTracker } from "../../test/helpers/temp-dir.js";
import {
  closeOStateDatabaseAsync,
  closeOStateDatabaseForTest,
} from "../state/o-state-db.js";

export function useStateDatabaseTempDirs() {
  return useAutoCleanupTempDirTracker((cleanup) =>
    afterEach(async () => {
      vi.restoreAllMocks();
      await closeOStateDatabaseAsync();
      closeOStateDatabaseForTest();
      cleanup();
    }),
  );
}
