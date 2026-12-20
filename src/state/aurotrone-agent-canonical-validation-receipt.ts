import {
  executeSqliteQuerySync,
  executeSqliteQueryTakeFirstSync,
  getNodeSqliteKysely,
} from "../infra/kysely-sync.js";
import type { EngineConnection } from "../infra/sql-connection.js";
import {
  getSqliteDatabaseAdmission,
  publishSqliteDatabaseAdmission,
  type SqliteDatabaseAdmissionKey,
} from "../infra/sqlite-database-admission.js";
import { assertCanonicalSessionValidationSchema } from "./o-agent-canonical-validation-schema.js";
import { CANONICAL_READY_COLUMN_DEFINITION } from "./o-agent-db-additive-columns.js";
import { findOAgentDatabaseIdentity } from "./o-agent-db-identity.js";
import type { DB } from "./o-agent-db.generated.js";
import { ensureColumn, tableHasColumn } from "./o-state-db-schema-helpers.js";

type ReceiptDatabase = { db: EngineConnection; agentId: string };
const canonicalReceiptAdmission: SqliteDatabaseAdmissionKey<string | null> = {
  name: "agent.canonical-validation-receipt",
  lifetime: "process",
  schemaDependent: true,
  read: (value) => (value === null || typeof value === "string" ? value : undefined),
};

export function hasOAgentCanonicalValidationReceiptColumn(db: EngineConnection): boolean {
  const { tableName, columnName } = CANONICAL_READY_COLUMN_DEFINITION;
  return tableHasColumn(db, tableName, columnName);
}

function physicalReceipt(database: ReceiptDatabase): string | undefined {
  const physical = findOAgentDatabaseIdentity(database);
  if (!physical || typeof physical.identity !== "string") {
    return undefined;
  }
  return JSON.stringify([1, database.agentId, physical.identity, physical.birthtime]);
}

export function hasPersistedOAgentCanonicalValidation(database: ReceiptDatabase): boolean {
  const receipt = physicalReceipt(database);
  return (
    receipt !== undefined &&
    getSqliteDatabaseAdmission(database.db, canonicalReceiptAdmission) === receipt
  );
}

export function loadOAgentCanonicalValidationReceipt(
  database: ReceiptDatabase,
  observation?: { canonicalReady: string | null },
): boolean {
  const receipt = physicalReceipt(database);
  if (!receipt) {
    return false;
  }
  let persisted = getSqliteDatabaseAdmission(database.db, canonicalReceiptAdmission);
  if (persisted === undefined) {
    if (!hasOAgentCanonicalValidationReceiptColumn(database.db)) {
      return false;
    }
    assertCanonicalSessionValidationSchema(database.db);
    persisted = observation
      ? observation.canonicalReady
      : (executeSqliteQueryTakeFirstSync(
          database.db,
          getNodeSqliteKysely<Pick<DB, "session_key_contract">>(database.db)
            .selectFrom("session_key_contract")
            .select("canonical_ready")
            .where("id", "=", 1),
        )?.canonical_ready ?? null);
    publishSqliteDatabaseAdmission(database.db, canonicalReceiptAdmission, persisted);
  }
  return persisted === receipt;
}

export function recordOAgentCanonicalValidation(database: ReceiptDatabase): void {
  if (!database.db.isTransaction) {
    throw new Error("Canonical validation receipt requires write admission");
  }
  const receipt = physicalReceipt(database);
  if (!receipt) {
    throw new Error("Canonical validation database owner is no longer current");
  }
  assertCanonicalSessionValidationSchema(database.db);
  if (!hasOAgentCanonicalValidationReceiptColumn(database.db)) {
    const { tableName, columnName, dataType } = CANONICAL_READY_COLUMN_DEFINITION;
    ensureColumn(database.db, tableName, `${columnName} ${dataType}`);
  }
  executeSqliteQuerySync(
    database.db,
    getNodeSqliteKysely<Pick<DB, "session_key_contract">>(database.db)
      .updateTable("session_key_contract")
      .set({ canonical_ready: receipt })
      .where("id", "=", 1),
  );
  publishSqliteDatabaseAdmission(database.db, canonicalReceiptAdmission, receipt);
}

export function clearPersistedOAgentCanonicalValidation(database: ReceiptDatabase): void {
  if (!hasOAgentCanonicalValidationReceiptColumn(database.db)) {
    return;
  }
  executeSqliteQuerySync(
    database.db,
    getNodeSqliteKysely<Pick<DB, "session_key_contract">>(database.db)
      .updateTable("session_key_contract")
      .set({ canonical_ready: null })
      .where("id", "=", 1)
      .where("canonical_ready", "is not", null),
  );
  publishSqliteDatabaseAdmission(database.db, canonicalReceiptAdmission, null);
}
