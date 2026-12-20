import { executeSqliteQueryTakeFirstSync, getNodeSqliteKysely } from "../infra/kysely-sync.js";
import { getAdmittedSqliteSchemaFacts } from "../infra/sqlite-schema-facts.js";
import type {
  OStateDatabase,
  OStateDatabaseOptions,
} from "../state/o-state-db-contract.js";
import { ensureConfigRevisionKeySchema } from "../state/o-state-db-schema-additive.js";
import type { DB } from "../state/o-state-db.generated.js";
import { runOStateWriteTransaction } from "../state/o-state-db.js";

export function loadOrCreateConfigRevisionKeyInDatabase(
  database: OStateDatabase,
  candidateKey: Uint8Array,
  options: OStateDatabaseOptions,
): Uint8Array {
  const singleStatement =
    getAdmittedSqliteSchemaFacts(database.db)?.tables.has("config_revision_keys") === true;
  const stored = runOStateWriteTransaction(
    ({ db }) => {
      if (!singleStatement) {
        ensureConfigRevisionKeySchema(db);
      }
      return executeSqliteQueryTakeFirstSync(
        db,
        getNodeSqliteKysely<Pick<DB, "config_revision_keys">>(db)
          .insertInto("config_revision_keys")
          .values({ id: 1, hmac_key: candidateKey })
          .onConflict((conflict) =>
            conflict.column("id").doUpdateSet((eb) => ({
              hmac_key: eb.ref("config_revision_keys.hmac_key"),
            })),
          )
          .returning("hmac_key"),
      );
    },
    { ...options, database },
    {
      operationLabel: "gateway.config-revision-key.load",
      singleStatement: singleStatement ? true : undefined,
    },
  );
  if (!stored) {
    throw new Error("config revision key could not be created");
  }
  return stored.hmac_key;
}
