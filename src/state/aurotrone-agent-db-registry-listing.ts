import { AsyncLocalStorage } from "node:async_hooks";
import path from "node:path";
import type { Result } from "@aurotrone/normalization-core/result";
import { cloneEnvWithPlatformSemantics } from "../config/config-env-vars.js";
import { resolveStateDir } from "../config/state-dir.js";
import { getDatabaseEngineInput } from "../infra/database-engine/context.js";
import type { EngineConnection } from "../infra/sql-connection.js";
import {
  getOrLoadSqliteDatabaseAdmissionForPath,
  publishSqliteDatabaseAdmission,
  type SqliteDatabaseAdmissionKey,
} from "../infra/sqlite-database-admission.js";
import {
  createSqliteLifecycleAggregateError,
  throwSqliteLifecycleErrors,
} from "../infra/sqlite-lifecycle-errors.js";
import { stageSqliteTransactionState } from "../infra/sqlite-post-commit.js";
import {
  inspectDatabasePathIdentitySync,
  type DatabasePathIdentity,
} from "../infra/sqlite-worker-identity.js";
import type { SqliteWorkerOperationSettlement } from "../infra/sqlite-worker-operation-settlement.js";
import { sessionChanges, type SessionRowChange } from "../sessions/session-row-changes.js";
import { resolveGlobalSingleton } from "../shared/global-singleton.js";
import {
  AUROTRONE_AGENT_SCHEMA_VERSION,
  type AgentDatabaseRegistryChange,
  type OAgentDatabaseRegistryReadResult,
  type OAgentDatabaseRegistrationCommit,
  type ORegisteredAgentDatabase,
} from "./o-agent-db-contract.js";
import { readOAgentDatabaseIdentity } from "./o-agent-db-identity.js";
import {
  hasUnavailableMissingSqlitePath,
  readRegisteredAgentDatabaseRows,
} from "./o-agent-db-registry.read.js";
import {
  isStateDatabaseReadAdmissionInvalidatedError,
  type OStateDatabaseReadAdmission,
} from "./o-state-db-async-lifecycle.js";
import type { OStateDatabaseOptions } from "./o-state-db-contract.js";
import {
  withExistingOStateDatabaseArtifactPreservingReadOnlyAsync,
  withExistingOStateDatabaseReadOnly,
  executeExistingOStateRead,
} from "./o-state-db-readonly.js";
import { resolveDatabasePath } from "./o-state-db.paths.js";
import { captureOStateReadContext } from "./o-state-worker-context.js";
type AgentDatabaseRegistrySource = {
  agentId: string;
  path: string;
  physicalPath: string;
  identity: string;
  schemaVersion: number;
};

export type AgentDatabaseRegistryMutation = {
  kind: "upsert" | "remove";
  sources: readonly AgentDatabaseRegistrySource[];
};

type AgentDatabaseRegistryMutationFilter = (
  mutation: AgentDatabaseRegistryMutation,
  entries: readonly ORegisteredAgentDatabase[] | undefined,
) => boolean;

function registeredPathKey(source: {
  agentId: string;
  path: string;
  identity: string;
  schemaVersion?: number;
}): SqliteDatabaseAdmissionKey<boolean> {
  return {
    name: `agent.registry:${JSON.stringify([source.agentId, path.resolve(source.path), source.identity, source.schemaVersion ?? AUROTRONE_AGENT_SCHEMA_VERSION])}`,
    read: (value) => (typeof value === "boolean" ? value : undefined),
  };
}

export function hasRegisteredOAgentDatabasePath(
  database: { db: EngineConnection; agentId: string; path: string },
  options: OStateDatabaseOptions,
): boolean {
  const { identity } = readOAgentDatabaseIdentity(database);
  return (
    getOrLoadSqliteDatabaseAdmissionForPath(
      resolveDatabasePath(options),
      registeredPathKey({ ...database, identity: `file:${identity}` }),
      () => undefined,
    ) === true
  );
}

type RegistryTransition = {
  operation: symbol;
  phase: "begin" | "commit" | "finish";
  mutation?: AgentDatabaseRegistryMutation;
};

type AgentDatabaseRegistryMemo = {
  pathname: string;
  token: symbol;
  entries?: readonly ORegisteredAgentDatabase[];
  transition?: RegistryTransition;
  next?: AgentDatabaseRegistryMemo;
};

const registry = resolveGlobalSingleton<{
  memo?: AgentDatabaseRegistryMemo;
  pending: Map<symbol, RegistryTransition & { pathname: string }>;
  publications: WeakSet<SessionRowChange>;
}>(Symbol.for("o.agentDatabaseRegistryMemo"), () => ({
  pending: new Map(),
  publications: new WeakSet(),
}));

export function emitOAgentDatabaseRegistryChange(
  agentId: string,
  database?: EngineConnection,
): void {
  const change: SessionRowChange = { all: true, scope: { agentId, topology: true } };
  registry.publications.add(change);
  sessionChanges.emit(change, database);
}

export function isOAgentDatabaseRegistryChange(change: SessionRowChange): boolean {
  return registry.publications.has(change);
}

function activateRegisteredAgentDatabasesMemo(
  options: OStateDatabaseOptions,
): AgentDatabaseRegistryMemo {
  const pathname = resolveDatabasePath(options);
  if (registry.memo?.pathname !== pathname) {
    registry.memo = { pathname, token: Symbol(pathname) };
  }
  return registry.memo;
}

export function readOAgentDatabaseRegistryToken(
  options: OStateDatabaseOptions = {},
): symbol {
  return activateRegisteredAgentDatabasesMemo(options).token;
}

export function invalidateRegisteredAgentDatabasesMemo(
  options: OStateDatabaseOptions,
): AgentDatabaseRegistryChange | undefined {
  return advanceRegisteredAgentDatabasesMemo(resolveDatabasePath(options));
}

function advanceRegisteredAgentDatabasesMemo(
  pathname: string,
  transition?: RegistryTransition,
): AgentDatabaseRegistryChange | undefined {
  if (transition?.phase === "begin") {
    registry.pending.set(transition.operation, {
      ...transition,
      pathname,
    });
  } else if (transition?.phase === "finish") {
    registry.pending.delete(transition.operation);
  }
  const previous = registry.memo;
  if (previous?.pathname !== pathname) {
    return undefined;
  }
  const memo = { pathname, token: Symbol(pathname), transition };
  previous.next = memo;
  registry.memo = memo;
  return { previous: previous.token, current: memo.token };
}

function captureRegistryMutation(
  kind: AgentDatabaseRegistryMutation["kind"],
  sources: readonly {
    agentId: string;
    path: string;
    schemaVersion?: number;
    capturedIdentity?: DatabasePathIdentity;
  }[],
): AgentDatabaseRegistryMutation | undefined {
  try {
    const captured: AgentDatabaseRegistrySource[] = [];
    for (const source of sources) {
      const identity = source.capturedIdentity ?? inspectDatabasePathIdentitySync(source.path);
      if (!identity) {
        return undefined;
      }
      captured.push({
        agentId: source.agentId,
        path: path.resolve(source.path),
        physicalPath: identity.canonicalPath,
        identity: identity.key,
        schemaVersion: source.schemaVersion ?? AUROTRONE_AGENT_SCHEMA_VERSION,
      });
    }
    return { kind, sources: captured };
  } catch {
    return undefined;
  }
}

export async function prepareOAgentDatabaseRegistryRemoval(
  agentId: string,
  options: OStateDatabaseOptions,
): Promise<() => void> {
  const read = await prepareOAgentDatabaseRegistrySnapshotRead({
    ...options,
    includeIncompatibleSchemaVersions: true,
  }).read();
  read.assertCurrent();
  if (read.result.status !== "available") {
    throw new Error("Aurotrone agent database registry is unavailable during deletion.");
  }
  const sources = read.result.entries.filter((entry) => entry.agentId === agentId);
  const mutation = sources.length > 0 ? captureRegistryMutation("remove", sources) : undefined;
  const pathname = resolveDatabasePath(options);
  return () => {
    advanceRegisteredAgentDatabasesMemo(pathname, {
      operation: Symbol("agent-registry-removal"),
      mutation,
      phase: "commit",
    });
    emitOAgentDatabaseRegistryChange(agentId);
  };
}

export function recordOAgentDatabaseRegistryMutation(
  database: { db: EngineConnection; path: string },
  kind: AgentDatabaseRegistryMutation["kind"],
  sources: readonly { agentId: string; path: string; schemaVersion?: number }[],
): void {
  const operation = Symbol("agent-registry-mutation");
  const mutation = captureRegistryMutation(kind, sources);
  for (const source of mutation?.sources ?? []) {
    publishSqliteDatabaseAdmission(database.db, registeredPathKey(source), kind === "upsert");
  }
  const advance = (phase: RegistryTransition["phase"]) =>
    advanceRegisteredAgentDatabasesMemo(database.path, { operation, mutation, phase });
  if (
    !stageSqliteTransactionState(database.db, {
      stage: () => advance("begin"),
      commit: () => {
        advance("commit");
        advance("finish");
      },
      rollback: () => advance("finish"),
    })
  ) {
    throw new Error("Registry mutation requires its canonical transaction publication scope");
  }
}

export type AgentDatabaseRegistration = ReturnType<
  typeof captureOAgentDatabaseRegistration
> & {
  nativeSettlement?: Promise<SqliteWorkerOperationSettlement>;
};

export async function settleAgentRegistration<T>(
  registration: AgentDatabaseRegistration,
  operation: () => Promise<T>,
): Promise<T> {
  let result: Result<T, unknown>;
  try {
    result = { ok: true, value: await operation() };
  } catch (error) {
    result = { ok: false, error };
  }
  try {
    registration.finish(await registration.nativeSettlement);
  } catch (error) {
    if (!result.ok) {
      throw createSqliteLifecycleAggregateError(
        [result.error, error],
        "Agent open and registration publication failed",
        result.error,
      );
    }
    throw error;
  }
  if (!result.ok) {
    throw result.error;
  }
  return result.value;
}

export function captureOAgentDatabaseRegistration(params: {
  kind?: AgentDatabaseRegistryMutation["kind"];
  agentId: string;
  agentPath: string;
  capturedIdentity?: DatabasePathIdentity;
  admission: OStateDatabaseReadAdmission;
  assertPublicationCurrent?: () => void;
  onRegistryChange?: (change: AgentDatabaseRegistryChange) => void;
}) {
  const options = { path: params.admission.databasePath };
  const operation = Symbol("agent-registry-registration");
  const mutation = captureRegistryMutation(params.kind ?? "upsert", [
    { agentId: params.agentId, path: params.agentPath, capturedIdentity: params.capturedIdentity },
  ]);
  const advance = (phase: RegistryTransition["phase"]) => {
    const change = advanceRegisteredAgentDatabasesMemo(options.path, {
      operation,
      mutation,
      phase,
    });
    if (change) {
      params.onRegistryChange?.(change);
    }
  };
  let active = false;
  let committed = false;
  let finished = false;
  const publishChange = () => {
    try {
      (params.assertPublicationCurrent ?? params.admission.assertCurrent)();
    } catch (error) {
      if (isStateDatabaseReadAdmissionInvalidatedError(error)) {
        return;
      }
      throw error;
    }
    emitOAgentDatabaseRegistryChange(params.agentId);
  };
  return {
    begin() {
      if (finished) {
        throw new Error("Agent database registration admission is closed");
      }
      if (!active) {
        active = true;
        advance("begin");
      }
    },
    recordCommitted(receipt: OAgentDatabaseRegistrationCommit) {
      if (
        finished ||
        !active ||
        receipt.agentId !== params.agentId ||
        receipt.agentPath !== params.agentPath ||
        receipt.stateDatabasePath !== params.admission.databasePath ||
        receipt.stateDatabaseIdentity !== params.admission.identity.key
      ) {
        throw new Error("Agent registration commit differs from its captured owner");
      }
      committed = true;
      try {
        params.admission.assertCurrent();
      } catch (error) {
        invalidateRegisteredAgentDatabasesMemo(options);
        if (isStateDatabaseReadAdmissionInvalidatedError(error)) {
          return;
        }
        throw error;
      }
      advance("commit");
    },
    finish(settlement?: SqliteWorkerOperationSettlement) {
      if (finished) {
        return;
      }
      finished = true;
      const uncertain = active && !committed && settlement?.kind === "unknown";
      const failures: unknown[] = [];
      try {
        try {
          if (uncertain) {
            const change = invalidateRegisteredAgentDatabasesMemo(options);
            if (change) {
              params.onRegistryChange?.(change);
            }
          }
          params.admission.assertCurrent();
        } catch (error) {
          if (isStateDatabaseReadAdmissionInvalidatedError(error)) {
            return;
          }
          throw error;
        } finally {
          registry.pending.delete(operation);
        }
        if (active && !uncertain) {
          advance("finish");
        }
      } catch (error) {
        failures.push(error);
      } finally {
        if (committed || uncertain) {
          try {
            publishChange();
          } catch (error) {
            failures.push(error);
          }
        }
        throwSqliteLifecycleErrors(failures, "Agent registration settlement failed");
      }
    },
  };
}

function cloneRegisteredAgentDatabases(
  entries: readonly ORegisteredAgentDatabase[],
  options: AgentDatabaseRegistryListOptions,
): ORegisteredAgentDatabase[] {
  const cloned = entries.map((entry) => ({ ...entry }));
  return options.includeIncompatibleSchemaVersions
    ? cloned
    : cloned.filter((entry) => entry.schemaVersion >= AUROTRONE_AGENT_SCHEMA_VERSION);
}

type AgentDatabaseRegistryListOptions = OStateDatabaseOptions & {
  includeIncompatibleSchemaVersions?: boolean;
};

class AgentDatabaseRegistryChangedError extends Error {
  constructor(message = "Agent database registry changed during discovery; retry the read.") {
    super(message);
    this.name = "AgentDatabaseRegistryChangedError";
  }
}

export function isAgentDatabaseRegistryChangedError(error: unknown): boolean {
  return error instanceof AgentDatabaseRegistryChangedError;
}

export function readRegisteredAgentDatabases(
  options: AgentDatabaseRegistryListOptions,
  artifactPreserving: false,
): ORegisteredAgentDatabase[];
export function readRegisteredAgentDatabases(
  options: AgentDatabaseRegistryListOptions,
  artifactPreserving: true,
): Promise<ORegisteredAgentDatabase[]>;
export function readRegisteredAgentDatabases(
  options: AgentDatabaseRegistryListOptions,
  artifactPreserving: boolean,
): ORegisteredAgentDatabase[] | Promise<ORegisteredAgentDatabase[]> {
  const pathname = resolveDatabasePath(options);
  const read = ({ db }: { db: EngineConnection }) =>
    readRegisteredAgentDatabaseRows(db, pathname, artifactPreserving);
  const finish = (entries: ORegisteredAgentDatabase[] | undefined) => {
    if (entries === undefined) {
      if (hasUnavailableMissingSqlitePath(pathname)) {
        throw new Error(`Aurotrone state database ${pathname} is unavailable.`);
      }
      return [];
    }
    return options.includeIncompatibleSchemaVersions
      ? entries
      : entries.filter((entry) => entry.schemaVersion >= AUROTRONE_AGENT_SCHEMA_VERSION);
  };
  return artifactPreserving
    ? withExistingOStateDatabaseArtifactPreservingReadOnlyAsync(read, options).then(finish)
    : finish(withExistingOStateDatabaseReadOnly(read, options));
}

export async function inspectORegisteredAgentDatabases(
  options: AgentDatabaseRegistryListOptions = {},
): Promise<ORegisteredAgentDatabase[]> {
  if (getDatabaseEngineInput("state")) {
    const read = await executeExistingOStateRead(
      options,
      { type: "agentDatabaseRegistry.read" },
      { current: true },
    );
    if (read?.result.status === "unavailable") {
      throw new Error(`Aurotrone state database ${resolveDatabasePath(options)} is unavailable.`);
    }
    return cloneRegisteredAgentDatabases(read?.result.entries ?? [], options);
  }
  return readRegisteredAgentDatabases(options, true);
}

export function listORegisteredAgentDatabases(
  options: AgentDatabaseRegistryListOptions = {},
): ORegisteredAgentDatabase[] {
  const memo = activateRegisteredAgentDatabasesMemo(options);
  const entries = (memo.entries ??= readRegisteredAgentDatabases(
    { ...options, includeIncompatibleSchemaVersions: true },
    false,
  ));
  return cloneRegisteredAgentDatabases(entries, options);
}

export async function listORegisteredAgentDatabasesAsync(
  options: AgentDatabaseRegistryListOptions = {},
): Promise<ORegisteredAgentDatabase[]> {
  const snapshot = await prepareOAgentDatabaseRegistrySnapshotRead(options).read();
  if (snapshot.result.status !== "available") {
    throw new Error(`Aurotrone state database ${resolveDatabasePath(options)} is unavailable.`);
  }
  return snapshot.result.entries;
}

type AgentDatabaseRegistryWitness = {
  memo: AgentDatabaseRegistryMemo;
  assertCurrent: () => void;
  followRegistration: (change: AgentDatabaseRegistryChange) => void;
  acceptEntries: (entries: readonly ORegisteredAgentDatabase[]) => void;
};

function createRegistrySnapshotReader(
  options: AgentDatabaseRegistryListOptions & { path: string; fresh?: true },
  scopedWitness: AgentDatabaseRegistryWitness | undefined,
  prepareWitness: (
    unchangedBy?: AgentDatabaseRegistryMutationFilter,
  ) => AgentDatabaseRegistryWitness,
  assertAdmissionCurrent: () => void,
): ReturnType<typeof prepareOAgentDatabaseRegistrySnapshotRead>["read"] {
  const inCapturedScope = AsyncLocalStorage.snapshot();
  return async (signal, unchangedBy) => {
    for (;;) {
      signal?.throwIfAborted();
      const witness = prepareWitness(unchangedBy);
      const { memo, assertCurrent, followRegistration } = witness;
      const assertReadCurrent = scopedWitness ? assertCurrent : assertAdmissionCurrent;
      assertReadCurrent();
      let entries = options.fresh ? undefined : memo.entries;
      if (!entries) {
        const reply = await inCapturedScope(() =>
          executeExistingOStateRead(
            options,
            { type: "agentDatabaseRegistry.read" },
            { signal, current: options.fresh },
          ),
        );
        const result = reply?.result;
        if (!scopedWitness && memo.next) {
          continue;
        }
        witness.acceptEntries(result?.status === "available" ? result.entries : []);
        assertReadCurrent();
        if (
          result?.status === "unavailable" ||
          (result === undefined && hasUnavailableMissingSqlitePath(options.path))
        ) {
          return { result: { status: "unavailable" }, assertCurrent, followRegistration };
        }
        entries = options.fresh
          ? (result?.entries ?? [])
          : (memo.entries ??= result?.entries ?? []);
      }
      return {
        result: {
          status: "available",
          entries: cloneRegisteredAgentDatabases(entries, options),
        },
        assertCurrent,
        followRegistration,
      };
    }
  };
}

export function prepareOAgentDatabaseRegistrySnapshotRead(
  inputOptions: AgentDatabaseRegistryListOptions & {
    fresh?: true;
  } = {},
  unchangedBy?: AgentDatabaseRegistryMutationFilter,
): {
  assertAdmissionCurrent: () => void;
  assertCurrent: () => void;
  followRegistration: (change: AgentDatabaseRegistryChange) => void;
  read(
    signal?: AbortSignal,
    unchangedBy?: AgentDatabaseRegistryMutationFilter,
  ): Promise<{
    result: OAgentDatabaseRegistryReadResult;
    assertCurrent: () => void;
    followRegistration: (change: AgentDatabaseRegistryChange) => void;
  }>;
} {
  try {
    const env = cloneEnvWithPlatformSemantics(inputOptions.env ?? process.env);
    env.AUROTRONE_STATE_DIR = resolveStateDir(env);
    const options = {
      ...inputOptions,
      env,
      path: resolveDatabasePath({ ...inputOptions, env }),
    };
    const assertAdmissionCurrent = captureOStateReadContext(options.path).admission
      .assertCurrent;
    const captureWitness = (filter = unchangedBy) => {
      const memo = activateRegisteredAgentDatabasesMemo(options);
      let cursor = memo;
      let invalidated = false;
      let referenceEntries = memo.entries;
      const followedRegistrations = new Set<symbol>();
      const unchanged = (mutation: AgentDatabaseRegistryMutation | undefined) => {
        if (!mutation || !filter) {
          return false;
        }
        return filter(mutation, referenceEntries);
      };
      const assertCurrent = () => {
        assertAdmissionCurrent();
        const current = registry.memo;
        if (invalidated) {
          throw new AgentDatabaseRegistryChangedError();
        }
        const pending = filter
          ? [...registry.pending.values()].filter(
              (registration) =>
                registration.pathname === options.path &&
                !followedRegistrations.has(registration.operation) &&
                !unchanged(registration.mutation),
            )
          : [];
        if (pending.length > 0) {
          throw new AgentDatabaseRegistryChangedError(
            "Agent database registry ownership is changing during discovery",
          );
        }
        while (cursor !== current) {
          const next = cursor.next;
          if (
            !filter ||
            !next?.transition ||
            (next.transition.phase === "commit" && !unchanged(next.transition.mutation))
          ) {
            invalidated = true;
            throw new AgentDatabaseRegistryChangedError();
          }
          cursor = next;
        }
      };
      const followRegistration = (change: AgentDatabaseRegistryChange) => {
        assertAdmissionCurrent();
        if (invalidated || registry.memo?.pathname !== cursor.pathname) {
          invalidated = true;
          throw new Error("Agent registration cannot replace an invalidated registry read");
        }
        let receipt = cursor;
        while (receipt.token !== change.current && receipt.next) {
          receipt = receipt.next;
        }
        if (receipt.token === change.current) {
          while (cursor.token !== change.previous && cursor.token !== change.current) {
            const preceding = cursor.next;
            if (
              !preceding?.transition ||
              (preceding.transition.phase === "commit" && !unchanged(preceding.transition.mutation))
            ) {
              invalidated = true;
              throw new Error("Agent registration cannot replace an invalidated registry read");
            }
            cursor = preceding;
          }
        }
        const next = cursor.token === change.current ? cursor : cursor.next;
        if (
          (cursor.token !== change.previous && cursor.token !== change.current) ||
          next?.token !== change.current
        ) {
          if (change.current !== registry.memo.token) {
            return;
          }
          invalidated = true;
          throw new Error("Agent registration cannot replace an invalidated registry read");
        }
        const operation = next.transition?.operation;
        if (operation) {
          followedRegistrations.add(operation);
        }
        cursor = next;
      };
      return {
        memo,
        assertCurrent,
        followRegistration,
        acceptEntries(entries: readonly ORegisteredAgentDatabase[]) {
          referenceEntries = entries;
        },
      };
    };
    const scopedWitness = unchangedBy ? captureWitness() : undefined;
    let preparedWitness = scopedWitness;
    return {
      assertAdmissionCurrent,
      assertCurrent: () => (preparedWitness?.assertCurrent ?? assertAdmissionCurrent)(),
      followRegistration(change) {
        if (!preparedWitness) {
          throw new Error("Agent registration requires a captured registry witness");
        }
        preparedWitness.followRegistration(change);
      },
      read: createRegistrySnapshotReader(
        options,
        scopedWitness,
        (filter) => {
          return (preparedWitness = scopedWitness ?? captureWitness(filter));
        },
        assertAdmissionCurrent,
      ),
    };
  } catch (error) {
    const rethrow = () => {
      throw error;
    };
    return {
      assertAdmissionCurrent: rethrow,
      assertCurrent: rethrow,
      followRegistration: rethrow,
      read: async () => rethrow(),
    };
  }
}
