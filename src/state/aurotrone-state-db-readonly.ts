import { AsyncLocalStorage } from "node:async_hooks";
import { lstatSync } from "node:fs";
import { isMainThread } from "node:worker_threads";
import { isPromiseLike } from "@aurotrone/normalization-core/promise-like";
import { withEngineStoreAdmission } from "../infra/database-engine/admission-scope.js";
import { hasErrnoCode } from "../infra/errno.js";
import { SqliteCoordinatorError } from "../infra/sqlite-lifecycle-errors.js";
import { hasVerifiedLiveSqliteOwner } from "../infra/sqlite-live-owner.js";
import { retainSnapshotWork } from "../infra/sqlite-readonly-location-cleanup.js";
import {
  prepareSqliteReadOnlyLocation,
  prepareSqliteReadOnlyLocationSync,
} from "../infra/sqlite-snapshot-source.js";
import { isUpdateRehearsalPrivateDatabase } from "../infra/update-rehearsal-paths.js";
import { runPluginSharedStateWork } from "../plugins/plugin-shared-state-admission.js";
import { getAsyncWorkSignal } from "../shared/async-work-scope.js";
import { resolveGlobalSingleton } from "../shared/global-singleton.js";
import {
  artifactPreservingReads,
  isLiveStateRead,
  isArtifactPreservingStateRead,
  withArtifactPreservingStateReads,
} from "./artifact-preserving-state-reads.js";
import {
  captureOStateDatabaseReadAdmission,
  AurotroneStateDatabaseCache,
} from "./o-state-db-cache.js";
import { readAdmittedStateContentVersion } from "./o-state-db-content-version.js";
import type {
  OStateDatabaseOptions,
  OStateSchemaReadAdmission,
} from "./o-state-db-contract.js";
import { assertStateFileSnapshotAllowed, isStatePostgres } from "./o-state-db-engine.js";
import {
  assertStateReadSchema,
  openOStateReadOnlyLocation,
  withOStateReadOnlyLocation,
} from "./o-state-db-read-connection.js";
import {
  withCachedOStateDatabaseReadOnly,
  withMaintenanceOStateDatabaseReadOnly,
  type ReusedOStateReadOnlyDatabase,
} from "./o-state-db-readonly-reuse.js";
import { isExistingOStateSchema } from "./o-state-db-schema-policy.js";
import { existingPathOrUndefined, resolveDatabasePath } from "./o-state-db.paths.js";
import {
  getODatabaseMaintenanceScope,
  hasAdmittedMaintenanceLiveAuthorityReads,
} from "./o-state-maintenance-context.js";
import { postgresStateReadSnapshot } from "./o-state-postgres-snapshot-context.js";
import {
  isStateReadReply,
  startOStateReadOperation,
  type OStateReadCompletion,
  type StateReadReply,
} from "./o-state-read-operation.js";
import {
  assertRetainedReadScopeAdmission,
  bindRetainedReadScope,
  createRetainedReadScope,
  readRetainedStateSnapshot,
  runRetainedReadScope,
  runSynchronousReadScope,
} from "./o-state-read-scope.js";
import { prepareOStateReadSnapshotSource } from "./o-state-read-snapshot-source.js";
import type {
  OStateReadReceipt,
  OStateReadOptions,
  OStateReadCommand,
  OStateReadOnlyDatabase,
  StateReadScopeOptions,
  RetainedReadScope,
  OStateReadSnapshotScope,
} from "./o-state-read.types.js";
import { captureOStateReadWorkerContext } from "./o-state-worker-context.js";

export { isArtifactPreservingStateRead, withArtifactPreservingStateReads };

const REUSE_IMAGE = { reuse: true } as const;
const disposableStateReads = resolveGlobalSingleton(
  Symbol.for("o.disposableStateReads"),
  () => new AsyncLocalStorage<RetainedReadScope[]>(),
);

const stateSnapshotReads = resolveGlobalSingleton(
  Symbol.for("o.stateSnapshotReads"),
  () => new AsyncLocalStorage<OStateReadSnapshotScope>(),
);

function exitStateReadSnapshot<T>(operation: () => T): T {
  return stateSnapshotReads.exit(() => postgresStateReadSnapshot.exit(operation));
}

function resolveStateReadCallerSignal(): AbortSignal | undefined {
  const signal = getAsyncWorkSignal();
  const snapshot = stateSnapshotReads.getStore();
  return snapshot && signal === snapshot.work.signal ? snapshot.callerSignal : signal;
}

export function hasActiveOStateDatabaseReadSnapshot(
  options: OStateDatabaseOptions = {},
): boolean {
  const current = stateSnapshotReads.getStore();
  return current?.active === true && current.path === resolveOStateReadPath(options);
}

export function getActiveOStateDatabaseReadSnapshot(
  options: OStateDatabaseOptions = {},
): Readonly<{ location: string }> | undefined {
  const current = stateSnapshotReads.getStore();
  return current?.path === resolveOStateReadPath(options) ? current.readSource() : undefined;
}

export async function getActiveOStateDatabaseReadSnapshotAsync(
  options: OStateDatabaseOptions = {},
): Promise<Readonly<{ location: string }> | undefined> {
  const current = stateSnapshotReads.getStore();
  if (current?.path !== resolveOStateReadPath(options)) {
    return undefined;
  }
  return current.work.track(async () => {
    await current.prepareSource?.();
    resolveStateReadCallerSignal()?.throwIfAborted();
    return getActiveOStateDatabaseReadSnapshot(options);
  });
}

export async function forkActiveOStateDatabaseReadSnapshot(
  options: OStateDatabaseOptions = {},
) {
  const pathname = resolveOStateReadPath(options);
  const current = stateSnapshotReads.getStore();
  if (current?.path !== pathname) {
    return undefined;
  }
  assertRetainedReadScopeAdmission(pathname, [current]);
  const signal = resolveStateReadCallerSignal();
  signal?.throwIfAborted();
  return current.work.track(() => current.forkSource(signal));
}

export async function withOStateDatabaseReadSnapshot<T>(
  operation: () => Promise<T>,
  options: StateReadScopeOptions = {},
): Promise<T> {
  const inheritedSignal = resolveStateReadCallerSignal();
  const callerSignal =
    options.signal && inheritedSignal
      ? AbortSignal.any([options.signal, inheritedSignal])
      : (options.signal ?? inheritedSignal);
  callerSignal?.throwIfAborted();
  const postgres = isStatePostgres();
  const pathname = resolveOStateReadPath(options);
  const current = stateSnapshotReads.getStore();
  if (current?.active && current.path === pathname) {
    return await operation();
  }
  const maintenance = getODatabaseMaintenanceScope();
  const live =
    isLiveStateRead() ||
    Boolean(maintenance && hasAdmittedMaintenanceLiveAuthorityReads(maintenance, pathname)) ||
    (options.preferLiveOwner === true &&
      !postgres &&
      hasVerifiedLiveSqliteOwner(pathname, { unknownOwner: "return-false" }));
  const lazy = options.lazy === true && !postgres && !live;
  if (!lazy && !existingPathOrUndefined(pathname)) {
    return await operation();
  }
  const env = options.env ?? process.env;
  const controller = new AbortController();
  let closeSnapshotWork: ((reason: unknown) => void) | undefined;
  const run = async () => {
    const source = await prepareOStateReadSnapshotSource({
      pathname,
      env,
      postgres,
      lazy,
      controller,
      callerSignal,
      admissionTimeoutMs: options.admissionTimeoutMs,
      allowStartupRollbackRecovery: options.allowStartupRollbackRecovery === true,
      live,
    });
    let readSucceeded = false;
    const snapshot = Object.assign(
      createRetainedReadScope(pathname, source.identity, () => source.cleanup(readSucceeded)),
      {
        readSource: source.readSource,
        prepareSource: source.prepareSource,
        forkSource: source.forkSource,
        recoverRollbackJournal: source.recoverRollbackJournal,
        env,
        callerSignal,
      },
    );
    const bind = () => stateSnapshotReads.run(snapshot, () => bindRetainedReadScope(snapshot));
    const lifecycle = source.postgresSnapshot
      ? postgresStateReadSnapshot.run({ path: pathname, snapshot: source.postgresSnapshot }, bind)
      : bind();
    closeSnapshotWork = lifecycle.abort;
    const closeFromCaller = () => lifecycle.abort(callerSignal?.reason);
    callerSignal?.addEventListener("abort", closeFromCaller, { once: true });
    if (callerSignal?.aborted) {
      closeFromCaller();
    }
    try {
      return await lifecycle.run(async () => {
        controller.signal.throwIfAborted();
        source.assertCurrent();
        const result = await operation();
        readSucceeded = true;
        return result;
      });
    } finally {
      callerSignal?.removeEventListener("abort", closeFromCaller);
    }
  };
  return await retainSnapshotWork(run(), () => {
    controller.abort(new Error("Shared-state snapshot admission closed"));
    closeSnapshotWork?.(controller.signal.reason);
  });
}

export function recoverOStateRollbackJournalForStartup(
  options: OStateDatabaseOptions = {},
): void {
  const pathname = resolveOStateReadPath(options);
  const current = stateSnapshotReads.getStore();
  if (current?.path === pathname) {
    assertRetainedReadScopeAdmission(pathname, [current]);
    current.recoverRollbackJournal();
  }
}

export async function withDisposableOStateReads<T>(
  pathname: string,
  operation: () => Promise<T>,
): Promise<T> {
  const resolvedPath = resolveOStateReadPath({ path: pathname });
  const scope = createRetainedReadScope(
    resolvedPath,
    captureOStateDatabaseReadAdmission(resolvedPath).identity,
  );
  return await runRetainedReadScope(scope, () =>
    disposableStateReads.run([...(disposableStateReads.getStore() ?? []), scope], operation),
  );
}

function requiresArtifactPreservingSnapshot(pathname: string): boolean {
  if (isStatePostgres() || isLiveStateRead()) {
    return false;
  }
  const maintenance = getODatabaseMaintenanceScope();
  if (maintenance && hasAdmittedMaintenanceLiveAuthorityReads(maintenance, pathname)) {
    return false;
  }
  const required =
    isArtifactPreservingStateRead("shared", pathname) &&
    !isUpdateRehearsalPrivateDatabase(pathname, process.env) &&
    !disposableStateReads.getStore()?.some((scope) => scope.active && scope.path === pathname) &&
    !hasVerifiedLiveSqliteOwner(pathname, { unknownOwner: "return-false" });
  if (required) {
    assertStateFileSnapshotAllowed();
  }
  return required;
}

type ScopedRead = ReturnType<typeof openOStateReadOnlyLocation>;
const synchronousReadSnapshots = resolveGlobalSingleton(
  Symbol.for("o.synchronousStateReadSnapshots"),
  (): { current: Map<string, ScopedRead> | undefined; currentAuthorityPath?: string } => ({
    current: undefined,
  }),
);

export function withSynchronousArtifactPreservingStateSnapshot<T>(
  operation: () => T,
  options?: { current?: OStateDatabaseOptions },
): T {
  if (options?.current) {
    const pathname = resolveOStateReadPath(options.current);
    const inherited = synchronousReadSnapshots.current;
    const inheritedAuthority = synchronousReadSnapshots.currentAuthorityPath;
    if (inherited && inheritedAuthority === pathname) {
      return operation();
    }
    return exitStateReadSnapshot(() => {
      synchronousReadSnapshots.current = undefined;
      synchronousReadSnapshots.currentAuthorityPath = pathname;
      try {
        return withArtifactPreservingStateReads(() =>
          withSynchronousArtifactPreservingStateSnapshot(operation),
        );
      } finally {
        synchronousReadSnapshots.current = inherited;
        synchronousReadSnapshots.currentAuthorityPath = inheritedAuthority;
      }
    });
  }
  if (!isArtifactPreservingStateRead() || synchronousReadSnapshots.current) {
    return operation();
  }
  const readers = new Map<string, ScopedRead>();
  synchronousReadSnapshots.current = readers;
  return runSynchronousReadScope(
    {
      readers,
      leave: () => {
        synchronousReadSnapshots.current = undefined;
      },
    },
    operation,
  );
}

export function resolveOStateReadPath(options: OStateDatabaseOptions): string {
  const pathname = resolveDatabasePath(options);
  assertOStateReadPathCurrent(pathname);
  return pathname;
}

export function assertOStateReadPathCurrent(pathname: string): void {
  const snapshot = stateSnapshotReads.getStore();
  const disposable = disposableStateReads.getStore();
  if (snapshot || disposable?.length) {
    assertRetainedReadScopeAdmission(pathname, [snapshot, ...(disposable ?? [])]);
  }
  isExistingOStateSchema(pathname);
}

function withOStateDatabaseReadOnlyIfOpen<T>(
  operation: (database: OStateReadOnlyDatabase) => T,
  pathname: string,
  currentAuthority = false,
): ReusedOStateReadOnlyDatabase<T> {
  const snapshot = stateSnapshotReads.getStore();
  if (snapshot?.active && snapshot.path === pathname) {
    AurotroneStateDatabaseCache.assertOStateDatabaseFreshOpenAllowedAtPath(
      pathname,
      snapshot.env,
    );
    const source = snapshot.readSource();
    if (source) {
      return { reused: true, value: readRetainedStateSnapshot(snapshot, source, operation) };
    }
  }
  if (
    (isArtifactPreservingStateRead("agent", pathname) &&
      (requiresArtifactPreservingSnapshot(pathname) ||
        isUpdateRehearsalPrivateDatabase(pathname, process.env))) ||
    (isStatePostgres() && !currentAuthority)
  ) {
    return { reused: false };
  }
  return withCachedOStateDatabaseReadOnly(
    operation,
    pathname,
    currentAuthority || synchronousReadSnapshots.currentAuthorityPath === pathname,
  );
}

function withFreshOStateDatabaseReadOnly<T>(
  operation: (database: OStateReadOnlyDatabase) => T,
  options: OStateDatabaseOptions,
  pathname: string,
): T {
  const env = options.env ?? process.env;
  AurotroneStateDatabaseCache.assertOStateDatabaseFreshOpenAllowedAtPath(pathname, env);
  if (synchronousReadSnapshots.currentAuthorityPath === pathname) {
    const maintained = withMaintenanceOStateDatabaseReadOnly(operation, pathname);
    if (maintained.reused) {
      return maintained.value;
    }
  }
  const readers = synchronousReadSnapshots.current;
  if (readers && requiresArtifactPreservingSnapshot(pathname)) {
    let opened = readers.get(pathname);
    if (!opened) {
      opened = openOStateReadOnlyLocation(
        pathname,
        prepareSqliteReadOnlyLocationSync(pathname, undefined, REUSE_IMAGE),
      );
      readers.set(pathname, opened);
    }
    assertStateReadSchema(opened.database.db, pathname);
    const result = operation(opened.database);
    if (isPromiseLike(result)) {
      throw new SqliteCoordinatorError("SQLite metadata snapshot read must remain synchronous");
    }
    return result;
  }
  const prepared = requiresArtifactPreservingSnapshot(pathname)
    ? prepareSqliteReadOnlyLocationSync(pathname, undefined, REUSE_IMAGE)
    : undefined;
  return withOStateReadOnlyLocation(
    operation,
    pathname,
    prepared ?? pathname,
    undefined,
    undefined,
    undefined,
    !isMainThread && !getODatabaseMaintenanceScope(),
  );
}

export function withOStateDatabaseReadOnly<T>(
  operation: (database: OStateReadOnlyDatabase) => T,
  options: OStateDatabaseOptions = {},
): T {
  const pathname = resolveOStateReadPath(options);
  if (synchronousReadSnapshots.current?.has(pathname)) {
    return withFreshOStateDatabaseReadOnly(operation, options, pathname);
  }
  const reused = withOStateDatabaseReadOnlyIfOpen(operation, pathname);
  if (reused.reused) {
    return reused.value;
  }
  return withFreshOStateDatabaseReadOnly(operation, options, pathname);
}

export function isOStateDatabaseDefinitelyAbsent(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  try {
    const pathname = resolveOStateReadPath({ env });
    const snapshot = stateSnapshotReads.getStore();
    if (
      synchronousReadSnapshots.current?.has(pathname) ||
      (snapshot?.active && snapshot.path === pathname && snapshot.readSource()) ||
      AurotroneStateDatabaseCache.getCachedOStateDatabase(pathname)?.db.isOpen
    ) {
      return false;
    }
    try {
      lstatSync(pathname);
      return false;
    } catch (error) {
      return hasErrnoCode(error, "ENOENT");
    }
  } catch {
    return false;
  }
}

export function withExistingOStateDatabaseReadOnly<T>(
  operation: (database: OStateReadOnlyDatabase) => T,
  options: OStateDatabaseOptions = {},
): T | undefined {
  const pathname = resolveOStateReadPath(options);
  if (synchronousReadSnapshots.current?.has(pathname)) {
    return withFreshOStateDatabaseReadOnly(operation, options, pathname);
  }
  const reused = withOStateDatabaseReadOnlyIfOpen(operation, pathname);
  if (reused.reused) {
    return reused.value;
  }
  const existingPath = existingPathOrUndefined(pathname);
  return existingPath === undefined
    ? undefined
    : withFreshOStateDatabaseReadOnly(operation, options, existingPath);
}

export function executeExistingOStateRead<Command extends OStateReadCommand>(
  options: OStateDatabaseOptions,
  command: Command,
  readOptions: OStateReadOptions = {},
): Promise<StateReadReply<Command["type"]> | undefined> {
  const type = command.type;
  const { context, current, live, mapError } = readOptions;
  const receipt: OStateReadReceipt = { phase: "before-read" };
  let completion: OStateReadCompletion;
  try {
    context?.admission.assertCurrent();
    const execute = () => startRetainedOStateRead(options, command, receipt, readOptions);
    const read = live
      ? () => artifactPreservingReads.run(false, () => exitStateReadSnapshot(execute))
      : current
        ? () => exitStateReadSnapshot(execute)
        : execute;
    completion = runPluginSharedStateWork(() =>
      context?.runInCapturedSchemaScope ? context.runInCapturedSchemaScope(read) : read(),
    );
  } catch (error) {
    throw mapError ? mapError(error, receipt.phase) : error;
  }
  return completion.then((reply) => {
    if (!reply || isStateReadReply(reply, type)) {
      return reply;
    }
    throw new Error(`Unexpected shared-state read reply for ${type}`);
  });
}

function startRetainedOStateRead(
  options: OStateDatabaseOptions,
  command: OStateReadCommand,
  receipt: OStateReadReceipt,
  {
    context: capturedContext,
    signal,
    current,
    live,
    mapError,
    preferIndependentWarmRead,
    snapshotPreparation,
    onChunk,
    onChunkAsync,
  }: OStateReadOptions,
): OStateReadCompletion {
  const currentRead = current || live;
  const pathname = resolveOStateReadPath(options);
  const inherited = stateSnapshotReads.getStore();
  const snapshot = inherited?.active && inherited.path === pathname ? inherited : undefined;
  const scopes: RetainedReadScope[] = [
    ...(snapshot ? [snapshot] : []),
    ...(disposableStateReads.getStore() ?? []).filter(
      (scope) => scope.active && scope.path === pathname,
    ),
  ];
  const env = snapshot?.env ?? options.env;
  const context = capturedContext ?? captureOStateReadWorkerContext({ path: pathname, env });
  if (capturedContext) {
    if (context.admission.databasePath !== pathname) {
      throw new Error("Shared-state read context does not match its selected source");
    }
    context.maintenanceScope?.assertAdmission();
    context.admission.assertCurrent();
  }
  const preserveArtifacts = requiresArtifactPreservingSnapshot(pathname);
  const controller = new AbortController();
  const callerSignal =
    signal ??
    (isArtifactPreservingStateRead() ? resolveStateReadCallerSignal() : snapshot?.callerSignal);
  const readSignal = callerSignal
    ? AbortSignal.any([callerSignal, controller.signal])
    : controller.signal;
  const run = () => {
    const inheritedSource = currentRead
      ? undefined
      : synchronousReadSnapshots.current?.get(pathname)?.snapshotSource?.retain();
    const start = () =>
      startOStateReadOperation(command, {
        pathname,
        snapshot: inheritedSource ?? snapshot?.readSource(),
        scopes,
        context,
        preserveArtifacts,
        preferIndependentWarmRead,
        snapshotPreparation,
        onChunk,
        onChunkAsync,
        controller,
        signal: readSignal,
        callerSignal,
        receipt,
        mapError,
      });
    if (snapshot?.prepareSource && !inheritedSource) {
      readSignal.throwIfAborted();
      return snapshot.prepareSource().then(
        () => {
          if (readSignal.aborted) {
            throw mapError ? mapError(readSignal.reason, receipt.phase) : readSignal.reason;
          }
          return start();
        },
        (error: unknown) => {
          throw mapError ? mapError(error, receipt.phase) : error;
        },
      );
    }
    return start();
  };
  const tracked = scopes.reduceRight<() => OStateReadCompletion>(
    (operation, scope) => () =>
      scope.work.run(() => {
        const completion = operation();
        void scope.work.track(() => completion).catch(() => undefined);
        return completion;
      }),
    run,
  );
  const maintenance = context.maintenanceScope;
  let completion: OStateReadCompletion | undefined;
  if (maintenance) {
    void maintenance.run(() => {
      const accepted = tracked();
      completion = accepted;
      return accepted;
    });
  } else {
    completion = tracked();
  }
  if (!completion) {
    throw new Error("Shared-state read maintenance scope did not start its operation");
  }
  void retainSnapshotWork(completion, () =>
    controller.abort(new Error("Shared-state read admission closed")),
  );
  return completion;
}

export function withExistingOStateDatabaseArtifactPreservingReadOnly<T>(
  operation: (database: OStateReadOnlyDatabase) => T,
  options: OStateDatabaseOptions = {},
  openStateSchemaReadAdmission?: OStateSchemaReadAdmission,
): T | undefined {
  if (openStateSchemaReadAdmission) {
    return withExistingOStateDatabaseCurrentReadOnly(
      operation,
      options,
      openStateSchemaReadAdmission,
    );
  }
  return withArtifactPreservingStateReads(() =>
    withExistingOStateDatabaseReadOnly(operation, options),
  );
}

export function withExistingOStateDatabaseCurrentReadOnly<T>(
  operation: (database: OStateReadOnlyDatabase) => T,
  options: OStateDatabaseOptions & {
    allowNativeRead?: true;
  } = {},
  openStateSchemaReadAdmission?: OStateSchemaReadAdmission,
): T | undefined {
  const pathname = resolveOStateReadPath(options);
  return exitStateReadSnapshot(() => {
    if (!openStateSchemaReadAdmission) {
      const reused = withOStateDatabaseReadOnlyIfOpen(operation, pathname, true);
      if (reused.reused) {
        return reused.value;
      }
    }
    if (existingPathOrUndefined(pathname) === undefined) {
      return undefined;
    }
    AurotroneStateDatabaseCache.assertOStateDatabaseFreshOpenAllowedAtPath(
      pathname,
      options.env ?? process.env,
    );
    const directRead =
      (isStatePostgres() || options.allowNativeRead || isLiveStateRead()) &&
      (!isArtifactPreservingStateRead() || isLiveStateRead()) &&
      (!openStateSchemaReadAdmission || options.allowNativeRead === true);
    if (!directRead) {
      assertStateFileSnapshotAllowed();
    }
    return withOStateReadOnlyLocation(
      operation,
      pathname,
      directRead ? pathname : prepareSqliteReadOnlyLocationSync(pathname, undefined, REUSE_IMAGE),
      openStateSchemaReadAdmission,
    );
  });
}

export function withExistingOStateDatabaseArtifactPreservingReadOnlyAsync<T>(
  operation: (database: OStateReadOnlyDatabase) => T,
  options: OStateDatabaseOptions = {},
): Promise<T | undefined> {
  return withArtifactPreservingStateReads(async () => {
    const pathname = resolveOStateReadPath(options);
    const snapshot = stateSnapshotReads.getStore();
    if (snapshot?.path === pathname && snapshot.prepareSource && !isStatePostgres()) {
      return snapshot.work.track(async () => {
        await snapshot.prepareSource!();
        resolveStateReadCallerSignal()?.throwIfAborted();
        const reused = withEngineStoreAdmission(() =>
          withOStateDatabaseReadOnlyIfOpen(operation, pathname),
        );
        return reused.reused ? reused.value : undefined;
      });
    }
    const reused = withEngineStoreAdmission(() =>
      withOStateDatabaseReadOnlyIfOpen(operation, pathname),
    );
    if (reused.reused) {
      return reused.value;
    }
    if (existingPathOrUndefined(pathname) === undefined) {
      return undefined;
    }
    const env = options.env ?? process.env;
    AurotroneStateDatabaseCache.assertOStateDatabaseFreshOpenAllowedAtPath(pathname, env);
    if (!requiresArtifactPreservingSnapshot(pathname)) {
      return withEngineStoreAdmission(() =>
        withOStateReadOnlyLocation(operation, pathname, pathname),
      );
    }
    const prepared = await prepareSqliteReadOnlyLocation(pathname, {
      preserveSourceArtifacts: true,
      reuse: true,
    });
    try {
      AurotroneStateDatabaseCache.assertOStateDatabaseFreshOpenAllowedAtPath(pathname, env);
    } catch (error) {
      prepared.cleanup();
      throw error;
    }
    return withEngineStoreAdmission(() =>
      withOStateReadOnlyLocation(operation, pathname, prepared),
    );
  });
}

export function readCurrentOStateDatabaseContentVersion(
  options: OStateDatabaseOptions = {},
): string | undefined {
  const pathname = resolveOStateReadPath(options);
  const env = options.env ?? process.env;
  return exitStateReadSnapshot(() => readAdmittedStateContentVersion(pathname, env));
}

export function withCurrentOStateReadScope<T>(
  options: OStateDatabaseOptions,
  operation: (pathname: string) => T,
): T {
  const pathname = resolveOStateReadPath(options);
  return exitStateReadSnapshot(() => operation(pathname));
}
