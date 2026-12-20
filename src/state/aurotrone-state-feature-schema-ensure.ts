import { isPostgresSqlConnection } from "../infra/sql-connection.js";
import type { EngineConnection } from "../infra/sql-connection.js";
import { createSqliteSchemaEnsurer } from "../infra/sqlite-schema-ensure.js";
import { ensureStatePostgresFragment } from "./o-state-db-engine.js";
import {
  openOStateDatabase,
  runOStateWriteTransaction,
  type OStateDatabaseOptions,
} from "./o-state-db.js";
import { getOStateFeatureSchemaSql } from "./o-state-feature-schema.js";
import { withPostgresSchemaAdmissionRetry } from "./o-state-postgres-admission.js";

export function createOStateSchemaEnsurer(params: {
  table: string;
  additionalTables?: readonly string[];
  indexes?: readonly string[];
  endMarker?: string;
  operationLabel: string;
}): (options?: OStateDatabaseOptions) => void {
  const schema = getOStateFeatureSchemaSql(params.table, {
    endMarker: params.endMarker ?? "\n) STRICT;\n",
    errorMessage: `Canonical state schema markers are missing for ${params.table}`,
  });
  const ensure = createSqliteSchemaEnsurer(() => schema, {
    tables: [params.table, ...(params.additionalTables ?? [])],
    indexes: params.indexes,
  });
  return (options = {}) => {
    const { db } = openOStateDatabase(options);
    const runWrite = (install: (database: EngineConnection) => void) =>
      runOStateWriteTransaction(
        ({ db: txDb }) => {
          if (isPostgresSqlConnection(txDb)) {
            ensureStatePostgresFragment(txDb, params.table);
          } else {
            install(txDb);
          }
        },
        options,
        { operationLabel: params.operationLabel },
      );
    if (isPostgresSqlConnection(db)) {
      withPostgresSchemaAdmissionRetry(db, () => runWrite(ensure));
    } else {
      ensure(db, runWrite);
    }
  };
}
