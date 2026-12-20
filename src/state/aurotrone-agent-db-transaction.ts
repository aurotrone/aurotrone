import { cloneEnvWithPlatformSemantics } from "../config/config-env-vars.js";
import { isPostgresSqlConnection } from "../infra/sql-connection.js";
import { readSqliteBusyTimeout } from "../infra/sqlite-busy-timeout.js";
import { withSqlitePostCommitPublications } from "../infra/sqlite-post-commit.js";
import {
  runSqliteImmediateTransaction,
  type SqliteTransactionOptions,
} from "../infra/sqlite-transaction.js";
import {
  assertAgentDeletionDatabaseCleanupAccess,
  getAgentDeletionDatabaseCleanup,
} from "./agent-deletion-cleanup.js";
import { retainAgentDatabase } from "./o-agent-db-borrower.js";
import type {
  OAgentDatabase,
  OAgentDatabaseOptions,
} from "./o-agent-db-contract.js";
import { getOAgentDatabaseIfOpen, openOAgentDatabase } from "./o-agent-db.js";

export async function runOAgentWriteWithYieldingAdmission<T>(
  operation: (database: OAgentDatabase) => T,
  options: OAgentDatabaseOptions,
  transactionOptions: Pick<
    SqliteTransactionOptions,
    "operationLabel" | "slowTransactionHoldMs"
  > = {},
): Promise<T | undefined> {
  const captured = {
    ...options,
    env: cloneEnvWithPlatformSemantics(options.env ?? process.env),
  };
  const database = openOAgentDatabase(captured);
  captured.path = database.path;
  const release = retainAgentDatabase(database.db);
  try {
    return await runSqliteImmediateTransaction(
      database.db,
      async () => () => {
        assertAgentDeletionDatabaseCleanupAccess(database, captured);
        return operation(database);
      },
      {
        ...transactionOptions,
        ...(isPostgresSqlConnection(database.db)
          ? {}
          : { busyTimeoutMs: readSqliteBusyTimeout(database.db) }),
        databaseLabel: database.path,
        operationLabel: transactionOptions.operationLabel ?? "agent.write",
        withCommit: getAgentDeletionDatabaseCleanup(captured)?.withCommit,
      },
      (write) => {
        if (getOAgentDatabaseIfOpen(captured) !== database) {
          throw new Error(`Agent database closed or replaced before write: ${database.path}`);
        }
        return withSqlitePostCommitPublications(database.db, write);
      },
    );
  } finally {
    release();
  }
}
