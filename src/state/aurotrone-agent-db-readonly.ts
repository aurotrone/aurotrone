import { registerNodeSqliteDisposeCallback } from "../infra/kysely-sync-cache-state.js";
import { sqlPublicationAnchor, type EngineConnection } from "../infra/sql-connection.js";
import { runSqliteReadOperationSync } from "../infra/sqlite-schema-facts.js";
import { normalizeAgentId } from "../routing/session-key.js";
import { resolveGlobalSingleton } from "../shared/global-singleton.js";
import { isArtifactPreservingStateRead } from "./artifact-preserving-state-reads.js";
import {
  getOAgentDatabaseIfOpen,
  retainAgentDatabase,
} from "./o-agent-db-borrower.js";
import type {
  OAgentDatabase,
  OAgentDatabaseOptions,
} from "./o-agent-db-contract.js";
import {
  createOAgentDatabaseClaim,
  type OAgentDatabaseClaim,
} from "./o-agent-db-identity.js";
import {
  openOAgentDatabaseReadOnly,
  readOAgentDatabase,
  readOAgentDatabaseSnapshot,
  withFreshOAgentDatabaseReadOnly,
  type OAgentDatabaseReadOnlyResult,
  type OAgentReadOnlyDatabase,
} from "./o-agent-db-readonly-open.js";
import {
  getMatchingOAgentDatabaseReadOnlyScope,
  retainCachedOAgentDatabaseReadOnly,
  withScopedOAgentDatabaseReadOnly,
  type OAgentDatabaseReadOnlyBehavior,
  OAgentDatabaseReadOnlyScope,
} from "./o-agent-db-readonly-scope.js";
import {
  isIncognitoOAgentSqlitePath,
  resolveOAgentSqlitePath,
} from "./o-agent-db.paths.js";

const companions = resolveGlobalSingleton(
  Symbol.for("o.agentDatabaseReadOnlyCompanions"),
  () => new WeakMap<EngineConnection, OAgentDatabaseReadOnlyScope>(),
);

export {
  openOAgentDatabaseReadOnly,
  type OAgentReadOnlyDatabase,
} from "./o-agent-db-readonly-open.js";

function findOpenAgentDatabase(
  options: OAgentDatabaseOptions,
): OAgentDatabase | undefined {
  try {
    return getOAgentDatabaseIfOpen(options);
  } catch {
    return undefined;
  }
}

export function retainOAgentDatabaseReadOnly(
  options: OAgentDatabaseOptions,
):
  | { found: true; database: OAgentReadOnlyDatabase; claim: OAgentDatabaseClaim }
  | { found: false; reason: "database-missing" | "schema-missing" } {
  const agentId = normalizeAgentId(options.agentId);
  const pathname = resolveOAgentSqlitePath({ ...options, agentId });
  if (isArtifactPreservingStateRead("agent", pathname)) {
    const inspected = openOAgentDatabaseReadOnly(options);
    return inspected.found
      ? {
          found: true,
          database: inspected.database,
          claim: createOAgentDatabaseClaim(inspected.database, inspected.database.close),
        }
      : inspected;
  }
  const scoped = getMatchingOAgentDatabaseReadOnlyScope(agentId, pathname);
  if (scoped) {
    return scoped.retain({ ...options, agentId, path: pathname });
  }
  const opened = findOpenAgentDatabase(options);
  if (opened && !opened.db.isTransaction) {
    return {
      found: true,
      database: opened,
      claim: createOAgentDatabaseClaim(opened, retainAgentDatabase(opened.db)),
    };
  }
  return retainCachedOAgentDatabaseReadOnly({ ...options, agentId, path: pathname });
}

export function withOAgentDatabaseReadOnly<T>(
  operation: (database: OAgentReadOnlyDatabase) => T,
  options: OAgentDatabaseOptions,
  behavior: OAgentDatabaseReadOnlyBehavior = {},
): OAgentDatabaseReadOnlyResult<T> {
  const agentId = normalizeAgentId(options.agentId);
  const pathname = resolveOAgentSqlitePath({ ...options, agentId });
  if (isArtifactPreservingStateRead("agent", pathname)) {
    return withFreshOAgentDatabaseReadOnly(operation, options, behavior);
  }
  if (isIncognitoOAgentSqlitePath(pathname, { agentId, env: options.env })) {
    return { found: false, reason: "database-missing" };
  }
  if (!behavior.allowExtension) {
    const scoped = getMatchingOAgentDatabaseReadOnlyScope(agentId, pathname);
    if (scoped) {
      return scoped.read(operation, { ...options, agentId, path: pathname }, behavior);
    }
  }
  const processOpened = behavior.allowExtension
    ? undefined
    : findOpenAgentDatabase({ ...options, agentId });
  if (processOpened?.db.isTransaction) {
    const companionOptions = { ...options, agentId };
    let scope = companions.get(processOpened.db);
    if (!scope) {
      scope = new OAgentDatabaseReadOnlyScope(true);
      const owned = scope;
      registerNodeSqliteDisposeCallback(sqlPublicationAnchor(processOpened.db), () =>
        owned.close(),
      );
      companions.set(processOpened.db, scope);
    }
    const owned = scope;
    return owned.run({ agentId: processOpened.agentId, path: processOpened.path }, () =>
      owned.read(operation, companionOptions, behavior),
    );
  }
  if (!processOpened) {
    return withScopedOAgentDatabaseReadOnly(
      operation,
      { ...options, agentId, path: pathname },
      behavior,
    );
  }
  if (behavior.snapshot) {
    return readOAgentDatabaseSnapshot(processOpened, operation);
  }
  return runSqliteReadOperationSync(processOpened.db, () =>
    readOAgentDatabase(processOpened, operation),
  );
}
