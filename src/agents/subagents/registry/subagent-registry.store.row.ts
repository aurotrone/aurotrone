import type { Selectable } from "kysely";
import type { DB as OStateKyselyDatabase } from "../../../state/o-state-db.generated.js";

export type SubagentRunSqliteRow = Selectable<OStateKyselyDatabase["subagent_runs"]>;
export type SubagentRunSqliteWriteRow = Omit<SubagentRunSqliteRow, "maintenance_protected"> & {
  maintenance_protected?: number | null;
};
