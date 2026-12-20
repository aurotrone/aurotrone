import { afterEach, expect, it } from "vitest";
import { useAutoCleanupTempDirTracker } from "../../test/helpers/temp-dir.js";
import { listDirectoryTreeStrictSync } from "../infra/directory-walk.js";
import {
  closeOAgentDatabasesAsync,
  openOAgentDatabase,
} from "./o-agent-db.js";
import {
  closeOStateDatabaseForTest,
  openOStateDatabase,
} from "./o-state-db.js";

const tempDirs = useAutoCleanupTempDirTracker(afterEach);

it("writes no clean-close sidecar when agent and state databases close cleanly", async () => {
  const env = { AUROTRONE_STATE_DIR: tempDirs.make("agent-no-seal-") };
  const agent = openOAgentDatabase({ agentId: "main", env });
  agent.db.exec("INSERT INTO auth_profile_state VALUES ('kept', '{}', 1)");
  openOStateDatabase({ env });
  await closeOAgentDatabasesAsync();
  closeOStateDatabaseForTest();

  const files = listDirectoryTreeStrictSync(env.AUROTRONE_STATE_DIR).map(
    ({ relativePath }) => relativePath,
  );
  expect(files.filter((file) => file.endsWith("o-agent.sqlite"))).toHaveLength(1);
  expect(files.filter((file) => file.endsWith(".seal"))).toEqual([]);
});
