import type { DatabaseSync } from "node:sqlite";
import type { SqliteIntegrityOperation } from "../infra/sqlite-integrity.js";
import { readSqliteUserVersion } from "../infra/sqlite-user-version.js";
import { configureSqlitePreSchemaPragmas } from "../infra/sqlite-wal.js";
import { normalizeAgentId } from "../routing/session-key.js";
import {
  AGENT_MEDIA_SCHEMA_VERSION,
  type OAgentDatabaseOptions,
} from "./o-agent-db-contract.js";
import * as maintenanceAuthority from "./o-agent-db-lease.js";
import { agentDatabaseIntegrityBeforeMutationSteps } from "./o-agent-db-schema-admission.js";
import {
  assertExistingAgentSchemaOwner,
  readExistingAgentSchemaMeta,
} from "./o-agent-db-schema-helpers.js";
import { ensureOAgentSchema } from "./o-agent-db-schema.js";
import { assertSupportedAgentMigrationSchemas } from "./o-agent-db-session-migrations.js";
import { resolveOAgentSqlitePath } from "./o-agent-db.paths.js";
import { AUROTRONE_SQLITE_BUSY_TIMEOUT_MS } from "./o-state-db-contract.js";

export function* migrateOAgentDatabaseToMediaPrerequisiteSchemaSteps(
  db: DatabaseSync,
  options: OAgentDatabaseOptions & { integrityCheck?: "quick" | "full" },
): SqliteIntegrityOperation<void> {
  const targetVersion = AGENT_MEDIA_SCHEMA_VERSION - 1;
  const userVersion = readSqliteUserVersion(db);
  if (userVersion > targetVersion) {
    return;
  }
  const agentId = normalizeAgentId(options.agentId);
  const pathname = resolveOAgentSqlitePath({ ...options, agentId });
  assertExistingAgentSchemaOwner(readExistingAgentSchemaMeta(db), agentId, pathname);
  assertSupportedAgentMigrationSchemas(db, pathname, userVersion);
  if (db.location()) {
    maintenanceAuthority.invalidateOAgentDatabaseIntegrityBeforeMutation(pathname);
  }
  yield* agentDatabaseIntegrityBeforeMutationSteps(db, agentId, pathname, {
    integrityCheck: options.integrityCheck,
  });
  configureSqlitePreSchemaPragmas(db, {
    busyTimeoutMs: AUROTRONE_SQLITE_BUSY_TIMEOUT_MS,
  });
  ensureOAgentSchema(
    db,
    agentId,
    pathname,
    targetVersion,
    undefined,
    undefined,
    false,
    options.integrityCheck,
  );
}
