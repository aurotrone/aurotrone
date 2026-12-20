import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { isPostgresSqlConnection } from "../infra/sql-connection.js";
import { withOTestState } from "../test-utils/o-test-state.js";
import type {
  OAgentDatabase,
  OAgentDatabaseOptions,
} from "./o-agent-db-contract.js";
import {
  getOAgentDatabaseValidation,
  invalidateOAgentDatabaseValidation,
} from "./o-agent-db-validation-cache.js";
import {
  closeOAgentDatabaseByPath,
  openOAgentDatabase,
} from "./o-agent-db.js";

type NativeAgentDatabase = OAgentDatabase & { db: DatabaseSync };

function assertNativeAgentDatabase(
  database: OAgentDatabase,
): asserts database is NativeAgentDatabase {
  if (isPostgresSqlConnection(database.db)) {
    throw new Error("Native validation fixture requires SQLite");
  }
}

export async function withReceiptFixture(
  populated: boolean,
  run: (
    database: NativeAgentDatabase,
    options: OAgentDatabaseOptions,
  ) => void | Promise<void>,
) {
  await withOTestState({ scenario: "minimal" }, async ({ env }) => {
    const options = { agentId: "main", env };
    let database = openOAgentDatabase(options);
    assertNativeAgentDatabase(database);
    if (populated) {
      database.db.exec(`INSERT INTO session_nodes
        (session_key, current_session_id, entry_json, updated_at)
        VALUES ('agent:main:existing', 'existing', '{"sessionId":"existing","updatedAt":1}', 1);
        UPDATE session_nodes SET entry_valid = 1;
        DELETE FROM session_canonical_validation_pending;`);
      invalidateOAgentDatabaseValidation(database.path, "a maintenance write");
      closeOAgentDatabaseByPath(database.path);
      database = openOAgentDatabase(options);
      assertNativeAgentDatabase(database);
    }
    await run(database, options);
  });
}

export function independentWorkerReceipt(database: OAgentDatabase) {
  const receipt = getOAgentDatabaseValidation(database);
  if (!receipt) {
    throw new Error("Expected physical validation receipt");
  }
  return {
    ...receipt,
    receiptId: randomUUID(),
    valid: receipt.valid.slice(0),
    revokedBy: receipt.revokedBy.slice(0),
    canonicalReady: receipt.canonicalReady.slice(0),
  };
}
