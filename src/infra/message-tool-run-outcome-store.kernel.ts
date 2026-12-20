import type { Insertable } from "kysely";
import type { DB as OAgentKyselyDatabase } from "../state/o-agent-db.generated.js";

export type MessageToolRunOutcomeInsert = Insertable<
  OAgentKyselyDatabase["message_tool_run_outcomes"]
>;
