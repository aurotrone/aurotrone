import { executeSqliteQuerySync, getNodeSqliteKysely } from "../../../infra/kysely-sync.js";
import type { DB as OAgentKyselyDatabase } from "../../../state/o-agent-db.generated.js";
import {
  type OAgentDatabaseOptions,
  runOAgentWriteTransaction,
} from "../../../state/o-agent-db.js";

type AcpParentStreamDatabase = Pick<OAgentKyselyDatabase, "acp_parent_stream_events">;

export async function recordAcpParentStreamEventsForTest(
  options: OAgentDatabaseOptions & {
    sessionId: string;
    runId: string;
    events: Array<{ event: Record<string, unknown>; createdAt: number }>;
  },
): Promise<void> {
  runOAgentWriteTransaction((database) => {
    const db = getNodeSqliteKysely<AcpParentStreamDatabase>(database.db);
    executeSqliteQuerySync(
      database.db,
      db.insertInto("acp_parent_stream_events").values(
        options.events.map(({ event, createdAt }, seq) => ({
          session_id: options.sessionId,
          run_id: options.runId,
          seq,
          event_json: JSON.stringify(event),
          created_at: createdAt,
        })),
      ),
    );
  }, options);
}
