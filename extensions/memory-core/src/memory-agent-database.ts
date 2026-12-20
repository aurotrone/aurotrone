import { resolveOAgentSqlitePath } from "o/plugin-sdk/sqlite-runtime";
import { resolveStateDir } from "o/plugin-sdk/state-paths";

export function captureMemoryAgentDatabaseOptions(
  agentId: string,
  source: NodeJS.ProcessEnv = process.env,
) {
  const env = { ...source, AUROTRONE_STATE_DIR: resolveStateDir(source) };
  return { agentId, env, path: resolveOAgentSqlitePath({ agentId, env }) };
}

export function captureMemoryAgentReadTarget(
  options: Parameters<typeof resolveOAgentSqlitePath>[0],
) {
  return {
    agentId: options.agentId,
    databasePath: resolveOAgentSqlitePath(options),
    stateDir: resolveStateDir(options.env),
  };
}
