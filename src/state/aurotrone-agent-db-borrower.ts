import type { EngineConnection } from "../infra/sql-connection.js";
import { normalizeAgentId } from "../routing/session-key.js";
import { resolveGlobalSingleton } from "../shared/global-singleton.js";
import {
  assertAgentCreationClaimAccess,
  assertAgentCreationClaimAliases,
} from "./agent-creation-claim.js";
import {
  AgentDatabaseAdmissionError,
  readAgentDatabaseAdmissionRefusal,
  readAgentDatabaseReadAdmissionRefusal,
} from "./agent-database-admission.js";
import {
  assertAgentDeletionCleanupAliases,
  assertAgentDeletionDatabaseCleanupAccess,
} from "./agent-deletion-cleanup.js";
import type {
  OAgentDatabase,
  OAgentDatabaseOptions,
} from "./o-agent-db-contract.js";
import { findOAgentDatabaseIdentity } from "./o-agent-db-identity.js";
import {
  isSameOAgentDatabasePath,
  resolveOAgentSqlitePath,
} from "./o-agent-db.paths.js";
import { observeODatabaseMaintenanceResource } from "./o-state-maintenance-context.js";

type AgentDatabaseBorrowers = {
  databases: Map<string, OAgentDatabase>;
  borrowers: WeakMap<EngineConnection, Set<object>>;
  idleTimers: WeakMap<EngineConnection, Disposable & { refresh(): void }>;
  failures: Map<string, unknown>;
  refreshIdleTimer?: (database: OAgentDatabase) => void;
};

export const agentDatabaseBorrowers = resolveGlobalSingleton<AgentDatabaseBorrowers>(
  Symbol.for("o.agentDatabaseBorrowers"),
  () => ({
    databases: new Map<string, OAgentDatabase>(),
    borrowers: new WeakMap<EngineConnection, Set<object>>(),
    idleTimers: new WeakMap<EngineConnection, Disposable & { refresh(): void }>(),
    failures: new Map<string, unknown>(),
  }),
);

const cache = agentDatabaseBorrowers;

export function retainAgentDatabase(db: EngineConnection): () => void {
  observeODatabaseMaintenanceResource(db);
  const borrowers = cache.borrowers.get(db) ?? new Set<object>();
  const borrower = {};
  borrowers.add(borrower);
  cache.borrowers.set(db, borrowers);
  return () => {
    if (borrowers.delete(borrower) && borrowers.size === 0) {
      cache.idleTimers.get(db)?.refresh();
    }
  };
}

export function getOAgentDatabaseIfOpen(
  options: OAgentDatabaseOptions,
): OAgentDatabase | undefined {
  const agentId = normalizeAgentId(options.agentId);
  const refusal = readAgentDatabaseAdmissionRefusal(agentId, options);
  if (refusal) {
    if (readAgentDatabaseReadAdmissionRefusal(agentId, options)) {
      throw new AgentDatabaseAdmissionError(refusal);
    }
    return undefined;
  }
  const pathname = resolveOAgentSqlitePath({ ...options, agentId });
  const database = cache.databases.get(pathname);
  if (!database?.db.isOpen) {
    assertAgentDeletionCleanupAliases(options, isSameOAgentDatabasePath);
    assertAgentCreationClaimAliases(options);
    return undefined;
  }
  if (cache.failures.has(pathname)) {
    throw cache.failures.get(pathname);
  }
  if (database.agentId !== agentId) {
    throw new Error(
      `Aurotrone agent database ${pathname} is already open for agent ${database.agentId}; requested agent ${agentId}.`,
    );
  }
  assertAgentDeletionDatabaseCleanupAccess(database, options);
  assertAgentCreationClaimAccess(database, options);
  observeODatabaseMaintenanceResource(database.db);
  cache.refreshIdleTimer?.(database);
  return database;
}

export function invalidateOAgentWritableProjections(
  databaseIdentity: string,
  invalidate: (database: EngineConnection) => void,
): void {
  for (const database of cache.databases.values()) {
    if (findOAgentDatabaseIdentity(database)?.identity === databaseIdentity) {
      invalidate(database.db);
    }
  }
}
