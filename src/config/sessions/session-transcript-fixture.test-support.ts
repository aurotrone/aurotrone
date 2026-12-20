import { openOAgentDatabase } from "../../state/o-agent-db.js";
import { withOTestState } from "../../test-utils/o-test-state.js";
import type { OTestState } from "../../test-utils/o-test-state.js";

export function transcriptScope(env: NodeJS.ProcessEnv, sessionId: string, storePath: string) {
  return { agentId: "main", env, sessionId, sessionKey: `agent:main:${sessionId}`, storePath };
}

export function withTranscriptDatabase<T>(
  sessionId: string,
  run: (fixture: {
    state: OTestState;
    database: ReturnType<typeof openOAgentDatabase>;
    scope: ReturnType<typeof transcriptScope>;
  }) => Promise<T>,
) {
  return withOTestState({ scenario: "minimal" }, (state) => {
    const database = openOAgentDatabase({ agentId: "main", env: state.env });
    return run({ state, database, scope: transcriptScope(state.env, sessionId, database.path) });
  });
}
