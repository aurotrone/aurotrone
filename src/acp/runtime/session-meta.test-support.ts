import { closeOAgentDatabasesAsync } from "../../state/o-agent-db.js";
import { closeOStateDatabaseAsync } from "../../state/o-state-db.js";
import { withTestDir } from "../../test-helpers/temp-dir.js";

export async function withAcpSessionTestDir<T>(
  options: Parameters<typeof withTestDir>[0],
  run: (dir: string) => Promise<T>,
): Promise<T> {
  return await withTestDir(options, async (dir) => {
    try {
      return await run(dir);
    } finally {
      await closeOAgentDatabasesAsync();
      await closeOStateDatabaseAsync();
    }
  });
}
