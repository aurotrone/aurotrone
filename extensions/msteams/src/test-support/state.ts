import { resetPluginStateStoreForTests } from "o/plugin-sdk/plugin-state-test-runtime";
import { closeOStateDatabaseAsync } from "o/plugin-sdk/sqlite-runtime-testing";
import { useAutoCleanupTempDirTracker } from "o/plugin-sdk/test-env";
import { afterAll } from "vitest";

export function useMSTeamsStateTempDirs() {
  return useAutoCleanupTempDirTracker((cleanup) =>
    afterAll(async () => {
      await closeOStateDatabaseAsync();
      resetPluginStateStoreForTests();
      cleanup();
    }),
  );
}
