import path from "node:path";
import {
  resolveIncognitoOAgentSqlitePath,
  resolveOAgentSqlitePath,
} from "./o-agent-db.paths.js";

export function resolveOAgentDatabaseDiscoveryPaths(params: {
  agentDir: string;
  agentId: string;
  env: NodeJS.ProcessEnv;
}): string[] {
  return [
    resolveOAgentSqlitePath(params),
    resolveIncognitoOAgentSqlitePath(params),
  ].map((pathname) => path.join(params.agentDir, path.basename(pathname)));
}
