import type { EngineConnection } from "../infra/sql-connection.js";
import { extractSqliteTableSchema } from "../infra/sqlite-schema-sql.js";
import type { OStateDatabaseOptions } from "./o-state-db-contract.js";
import { runExistingOStateWriteTransaction } from "./o-state-db-existing-write.js";
import type { OStateLeaseContext } from "./o-state-lease-context.js";
import { getODatabaseMaintenanceScope } from "./o-state-maintenance-context.js";
import { AUROTRONE_STATE_SCHEMA_SQL } from "./o-state-schema.js";

const existingAgentLeaseSchema = ["schema_meta", "state_leases", "agent_database_leases"]
  .map((table) =>
    extractSqliteTableSchema(AUROTRONE_STATE_SCHEMA_SQL, table, {
      endMarker: ") STRICT;",
      errorMessage: "Existing agent lease schema is unavailable.",
    }),
  )
  .join("\n");

export function withExistingAgentLeaseWrite<T>(
  maintenance: OStateLeaseContext,
  options: OStateDatabaseOptions,
  operation: (db: EngineConnection) => T,
): T {
  return runExistingOStateWriteTransaction(
    ({ db }) => {
      maintenance.assertOwnedInTransaction(db);
      const result = operation(db);
      maintenance.assertOwnedInTransaction(db);
      return result;
    },
    options,
    {
      operationLabel: "agent.database.maintenance.admission",
      schemaSql: existingAgentLeaseSchema,
      integrityCheck: getODatabaseMaintenanceScope()?.sqliteIntegrityCheck,
      schemaCompatibility: { allowedMissingColumns: ["agent_database_leases.provenance"] },
    },
  );
}
