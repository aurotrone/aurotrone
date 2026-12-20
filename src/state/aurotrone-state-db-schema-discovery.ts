import { existsSync } from "node:fs";
import { isPostgresSqlConnection } from "../infra/sql-connection.js";
import { openSqliteReadOnlyDatabase } from "../infra/sqlite-snapshot-source.js";
import { hasUpdateDoctorMigrationCapture } from "../infra/update-doctor-migration-context.js";
import type {
  OStateDatabaseOptions,
  OStateDatabaseSchemaMigration,
} from "./o-state-db-contract.js";
import { isStatePostgres } from "./o-state-db-engine.js";
import {
  withExistingOStateDatabaseArtifactPreservingReadOnly,
  withExistingOStateDatabaseArtifactPreservingReadOnlyAsync,
} from "./o-state-db-readonly.js";
import { detectOStateDatabaseSchemaMigrationsFromDatabase } from "./o-state-db-schema-repair.js";
import { resolveDatabasePath } from "./o-state-db.paths.js";

export async function detectOStateDatabaseSchemaMigrationsAsync(
  options: OStateDatabaseOptions = {},
): Promise<OStateDatabaseSchemaMigration[]> {
  const pathname = resolveDatabasePath(options);
  return (
    (await withExistingOStateDatabaseArtifactPreservingReadOnlyAsync(
      ({ db }) =>
        isPostgresSqlConnection(db)
          ? []
          : detectOStateDatabaseSchemaMigrationsFromDatabase(db, pathname),
      { ...options, path: pathname },
    )) ?? []
  );
}

export function detectOStateDatabaseSchemaMigrations(
  options: OStateDatabaseOptions = {},
  behavior: { artifactPreservingReadOnly?: boolean } = {},
): OStateDatabaseSchemaMigration[] {
  const pathname = resolveDatabasePath(options);
  if (!existsSync(pathname)) {
    return [];
  }
  if (
    isStatePostgres() ||
    behavior.artifactPreservingReadOnly ||
    hasUpdateDoctorMigrationCapture()
  ) {
    return (
      withExistingOStateDatabaseArtifactPreservingReadOnly(
        ({ db }) => {
          if (isPostgresSqlConnection(db)) {
            return [];
          }
          return detectOStateDatabaseSchemaMigrationsFromDatabase(db, pathname);
        },
        { ...options, path: pathname },
      ) ?? []
    );
  }
  const db = openSqliteReadOnlyDatabase(pathname, { readOnly: true });
  try {
    return detectOStateDatabaseSchemaMigrationsFromDatabase(db, pathname);
  } finally {
    db.close();
  }
}
