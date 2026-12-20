import type { DatabaseSync } from "node:sqlite";
import type { OAgentDatabase } from "../state/o-agent-db.js";
import { admitSqliteSchema } from "./sqlite-schema-facts.js";
import { createSqliteWalReclamationResult } from "./sqlite-wal-reclamation.js";

export function createMigrationDatabaseHandle(
  database: DatabaseSync,
  agentId: string,
  pathname: string,
): OAgentDatabase {
  admitSqliteSchema(database);
  return {
    agentId,
    db: database,
    path: pathname,
    walMaintenance: {
      checkpoint: () => false,
      stop: async () => {},
      close: () => false,
      reclaimFreePages: createSqliteWalReclamationResult,
    },
  };
}
