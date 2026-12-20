import type { DatabaseSync } from "node:sqlite";
import type { EngineConnection } from "../infra/sql-connection.js";
import { isPostgresSqlConnection } from "../infra/sql-connection.js";
import { registerLiveSqliteSnapshotOwner } from "../infra/sqlite-live-snapshot.js";
import { resolveGlobalSingleton } from "../shared/global-singleton.js";
import type { OStateDatabase } from "./o-state-db-contract.js";

function createOStateSnapshotOwnerRegistry() {
  const releases = new WeakMap<DatabaseSync, () => void>();
  return {
    register(
      database: OStateDatabase,
      getCurrent: () => OStateDatabase | undefined,
    ): void {
      if (isPostgresSqlConnection(database.db)) {
        return;
      }
      releases.set(
        database.db,
        registerLiveSqliteSnapshotOwner({
          database: database.db,
          databasePath: database.path,
          assertCurrent: () => {
            if (getCurrent() !== database || !database.db.isOpen) {
              throw new Error("Aurotrone state snapshot owner is no longer current");
            }
          },
        }),
      );
    },
    release(database: EngineConnection): void {
      if (isPostgresSqlConnection(database)) {
        return;
      }
      releases.get(database)?.();
      releases.delete(database);
    },
  };
}

export const AurotroneStateSnapshotOwners = resolveGlobalSingleton(
  Symbol.for("o.stateSnapshotOwners"),
  createOStateSnapshotOwnerRegistry,
);
