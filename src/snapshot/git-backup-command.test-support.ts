import { backupGitCreateCommand } from "../commands/backup-git.js";
import { defaultRuntime } from "../runtime.js";
import { closeOAgentDatabasesAsync } from "../state/o-agent-db.js";
import { closeOStateDatabaseAsync } from "../state/o-state-db.js";

try {
  const agentId = process.argv[3];
  await backupGitCreateCommand(defaultRuntime, {
    repository: process.argv[2],
    ...(agentId ? { agents: [agentId] } : { all: true }),
    json: true,
  });
} finally {
  await closeOAgentDatabasesAsync();
  await closeOStateDatabaseAsync();
}
