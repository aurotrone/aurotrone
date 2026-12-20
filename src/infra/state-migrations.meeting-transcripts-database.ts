import type { DB as OStateKyselyDatabase } from "../state/o-state-db.generated.js";
import { getNodeSqliteKysely } from "./kysely-sync.js";
import type { EngineConnection } from "./sql-connection.js";

type MeetingTranscriptMigrationDatabase = Pick<
  OStateKyselyDatabase,
  | "meeting_transcript_sessions"
  | "meeting_transcript_summaries"
  | "meeting_transcript_utterances"
  | "migration_runs"
  | "migration_sources"
>;

export function migrationDb(db: EngineConnection) {
  return getNodeSqliteKysely<MeetingTranscriptMigrationDatabase>(db);
}
