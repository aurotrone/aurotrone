import path from "node:path";
import { isMainThread } from "node:worker_threads";
import { cloneEnvWithPlatformSemantics } from "../config/config-env-vars.js";
import { resolveStateDir } from "../config/state-dir.js";
import { racePromiseWithAbortSignal } from "../infra/abort-signal.js";
import { isPostgresSqlConnection } from "../infra/sql-connection.js";
import { runWithSqliteBusyTimeout } from "../infra/sqlite-busy-timeout.js";
import { runSqliteIntegrityOperationInWorker } from "../infra/sqlite-integrity-operation.js";
import {
  assertSqliteIntegrityInWorker,
  runSqliteIntegrityCheckInWorkerSync,
} from "../infra/sqlite-integrity-worker.js";
import {
  runSqliteIntegrityCheckSync,
  runSqliteIntegrityOperationSync,
  type SqliteIntegrityCheck,
  type SqliteIntegrityOperation,
} from "../infra/sqlite-integrity.js";
import { withSqlitePostCommitPublications } from "../infra/sqlite-post-commit.js";
import {
  runSqliteImmediateTransactionSync,
  runSqliteSingleStatementSync,
  type SqliteTransactionOptions,
} from "../infra/sqlite-transaction.js";
import { registerDeferredSqliteWalWriteAdmission } from "../infra/sqlite-wal-write-admission.js";
import { requestSqliteWorkerOperationAdmission } from "../infra/sqlite-worker-operation-admission.js";
import { normalizeAgentId } from "../routing/session-key.js";
import { createDeferredCore } from "../shared/deferred.js";
import {
  assertAgentCreationClaimAccess,
  assertAgentCreationClaimCurrent,
} from "./agent-creation-claim.js";
import { assertAgentDatabaseAdmitted } from "./agent-database-admission.js";
import {
  assertAgentDeletionDatabaseCleanupAccess,
  getAgentDeletionDatabaseCleanup,
} from "./agent-deletion-cleanup.js";
import { isArtifactPreservingStateRead } from "./artifact-preserving-state-reads.js";
import { retainAgentDatabase } from "./o-agent-db-borrower.js";
import type {
  OAgentDatabase,
  OAgentDatabaseOptions,
  OAgentDatabaseRegistrationObserver,
  OAgentDatabaseRepairAdmission,
} from "./o-agent-db-contract.js";
import { assertOAgentDatabaseIdentity } from "./o-agent-db-identity.js";
import type { prepareOAgentDatabaseWorkerLease } from "./o-agent-db-lease.js";
import {
  agentDatabaseLifecycle as cache,
  type PendingAgentDatabaseOpen,
} from "./o-agent-db-lifecycle.js";
import { assertAgentDatabaseResourceAdmission } from "./o-agent-db-resources.js";
import { revalidateAgentDatabaseTerminalOpenAsync } from "./o-agent-db-terminal.js";
import {
  getOAgentDatabaseValidationForTransfer,
  type OAgentDatabaseValidation,
} from "./o-agent-db-validation-cache.js";
import { withWorkerAdmission } from "./o-agent-db-worker-admission.js";
import {
  INCOGNITO_AGENT_SQLITE_BASENAME,
  resolveOAgentSqlitePath,
} from "./o-agent-db.paths.js";
import type {
  AgentDatabaseRequestExecutionSource,
  OAgentDatabaseAdmissionExecution,
} from "./o-agent-execution-admission-contract.js";
import {
  getODatabaseMaintenanceScope,
  observeODatabaseMaintenanceResource,
} from "./o-state-db-async-lifecycle.js";
import { AUROTRONE_SQLITE_BUSY_TIMEOUT_MS } from "./o-state-db-contract.js";

export type OAgentDatabaseWriteAdmission = <T>(
  run: (
    assertCurrent: () => void,
    validation?: OAgentDatabaseValidation,
    integrityRevoked?: boolean,
  ) => T | Promise<T>,
) => Promise<T>;

function assertAgentDatabaseOpenAuthority(
  operation: SqliteIntegrityOperation<OAgentDatabase>,
  assertCurrent?: () => void,
): void {
  try {
    assertCurrent?.();
  } catch (error) {
    const refusal = new Error("Agent database open authority was refused", { cause: error });
    try {
      operation.throw(refusal);
    } catch (cleanupError) {
      if (cleanupError !== refusal) {
        throw new AggregateError(
          [error, cleanupError],
          `Agent database authority and cleanup failed: ${cleanupError instanceof Error ? cleanupError.message : String(cleanupError)}`,
          {
            cause: cleanupError,
          },
        );
      }
    }
    throw error;
  }
}

function assertAgentDatabaseOperationCurrent(
  database: OAgentDatabase,
  options: OAgentDatabaseOptions,
  pending: PendingAgentDatabaseOpen,
  assertCurrent?: () => void,
): void {
  pending.controller.signal.throwIfAborted();
  assertAgentDatabaseAdmitted(database.agentId, { env: options.env });
  if (cache.databases.get(pending.path) !== database || !database.db.isOpen) {
    throw new Error(`Agent database closed before its admitted operation: ${pending.path}`);
  }
  assertAgentDeletionDatabaseCleanupAccess(database, options);
  assertAgentCreationClaimAccess(database, options);
  assertCurrent?.();
}

function assertAgentDatabaseWriteAllowed(pathname: string): void {
  if (path.basename(pathname) === INCOGNITO_AGENT_SQLITE_BASENAME) {
    throw new Error("Incognito sessions use the memory session actor, not a SQLite database.");
  }
  if (isArtifactPreservingStateRead("agent", pathname)) {
    throw new Error("Programming error: writable agent database open during read-only inspection.");
  }
}

export function createOAgentDatabaseAdmissionOwner(
  openSteps: (
    options: OAgentDatabaseOptions,
    pending?: PendingAgentDatabaseOpen,
    preparedLease?: ReturnType<typeof prepareOAgentDatabaseWorkerLease>,
    registrationObserver?: OAgentDatabaseRegistrationObserver,
    repairAdmission?: OAgentDatabaseRepairAdmission,
  ) => SqliteIntegrityOperation<OAgentDatabase>,
) {
  function openOAgentDatabase(
    options: OAgentDatabaseOptions,
    preparedLease?: ReturnType<typeof prepareOAgentDatabaseWorkerLease>,
    registrationObserver?: OAgentDatabaseRegistrationObserver,
  ): OAgentDatabase {
    return openAgentDatabase(options, preparedLease, registrationObserver);
  }

  function openAgentDatabase(
    options: OAgentDatabaseOptions,
    preparedLease?: ReturnType<typeof prepareOAgentDatabaseWorkerLease>,
    registrationObserver?: OAgentDatabaseRegistrationObserver,
    repairAdmission?: OAgentDatabaseRepairAdmission,
  ): OAgentDatabase {
    assertAgentDatabaseWriteAllowed(resolveOAgentSqlitePath(options));
    const run = () => {
      const steps = openSteps(
        options,
        undefined,
        preparedLease,
        registrationObserver,
        repairAdmission,
      );
      const assertCurrent = () => {
        repairAdmission?.assertCurrent?.();
        if (preparedLease && !isMainThread) {
          requestSqliteWorkerOperationAdmission({
            stage: "prepare",
            facts: { kind: "agent-open-resume", lease: preparedLease.receipt },
          });
        }
      };
      return runSqliteIntegrityOperationSync(
        steps,
        () => assertAgentDatabaseOpenAuthority(steps, assertCurrent),
        isMainThread ? runSqliteIntegrityCheckInWorkerSync : undefined,
      );
    };
    const scope = getODatabaseMaintenanceScope();
    return scope ? scope.run(run) : run();
  }

  async function openOAgentDatabaseInWorker(
    options: OAgentDatabaseOptions,
    preparedLease: ReturnType<typeof prepareOAgentDatabaseWorkerLease>,
    registrationObserver: OAgentDatabaseRegistrationObserver,
    signal: AbortSignal,
  ): Promise<OAgentDatabase> {
    assertAgentDatabaseWriteAllowed(resolveOAgentSqlitePath(options));
    const steps = openSteps(options, undefined, preparedLease, registrationObserver);
    const assertCurrent = () =>
      assertAgentDatabaseOpenAuthority(steps, () => {
        signal.throwIfAborted();
        requestSqliteWorkerOperationAdmission({
          stage: "prepare",
          facts: { kind: "agent-open-resume", lease: preparedLease.receipt },
        });
      });
    const database = await runSqliteIntegrityOperationInWorker(steps, {
      busyTimeoutMs: AUROTRONE_SQLITE_BUSY_TIMEOUT_MS,
      signal,
      beforeResume: assertCurrent,
    });
    if (!database) {
      throw new Error("Agent database opening ended without its native owner");
    }
    return database;
  }

  function runOAgentWriteTransaction<T>(
    operation: (database: OAgentDatabase) => T,
    options: OAgentDatabaseOptions,
    transactionOptions: Pick<
      SqliteTransactionOptions,
      "busyTimeoutMs" | "operationLabel" | "slowTransactionHoldMs" | "diagnosticContext"
    > & {
      repairAdmission?: OAgentDatabaseRepairAdmission;
      singleStatement?: boolean;
    } = {},
  ): T {
    const { repairAdmission, singleStatement, ...writeOptions } = transactionOptions;
    const database = openAgentDatabase(options, undefined, undefined, repairAdmission);
    const deletionCommit = getAgentDeletionDatabaseCleanup(options)?.withCommit;
    const withCommit = repairAdmission
      ? (commit: () => void) => {
          repairAdmission.assertCurrent?.();
          if (repairAdmission.expectedIdentity) {
            assertOAgentDatabaseIdentity(database, repairAdmission.expectedIdentity);
          }
          if (deletionCommit) {
            deletionCommit(commit);
          } else {
            commit();
          }
        }
      : deletionCommit;
    const write = () => {
      assertAgentDeletionDatabaseCleanupAccess(database, options);
      assertAgentCreationClaimAccess(database, options);
      return operation(database);
    };
    if (singleStatement && !withCommit && !isPostgresSqlConnection(database.db)) {
      return runWithSqliteBusyTimeout(
        database.db,
        writeOptions.busyTimeoutMs ?? AUROTRONE_SQLITE_BUSY_TIMEOUT_MS,
        () => runSqliteSingleStatementSync(database.db, write),
      );
    }
    return withSqlitePostCommitPublications(database.db, () =>
      runSqliteImmediateTransactionSync(database.db, write, {
        busyTimeoutMs: writeOptions.busyTimeoutMs ?? AUROTRONE_SQLITE_BUSY_TIMEOUT_MS,
        databaseLabel: database.path,
        ...writeOptions,
        operationLabel: writeOptions.operationLabel ?? "agent.write",
        withCommit,
      }),
    );
  }

  function withOAgentDatabaseAsync<T>(
    inputOptions: OAgentDatabaseOptions,
    operation: (database: OAgentDatabase) => T | Promise<T>,
    assertCurrent?: () => void,
    signal?: AbortSignal,
  ): Promise<T> {
    const run = () =>
      runAgentDatabaseAsync(inputOptions, operation, assertCurrent, signal, "native");
    const scope = getODatabaseMaintenanceScope();
    return scope ? scope.run(run) : run();
  }

  function withOAgentDatabaseRuntime<T>(
    inputOptions: OAgentDatabaseOptions,
    operation: (database: OAgentDatabase) => T | Promise<T>,
    assertCurrent?: () => void,
    signal?: AbortSignal,
    onRegistryChange?: AgentDatabaseRequestExecutionSource["onRegistryChange"],
  ): Promise<T> {
    const run = () =>
      runAgentDatabaseAsync(
        inputOptions,
        operation,
        assertCurrent,
        signal,
        undefined,
        undefined,
        onRegistryChange,
      );
    const scope = getODatabaseMaintenanceScope();
    return scope ? scope.run(run) : run();
  }

  function withOAgentDatabaseRuntimeFromExecution<T>(
    inputOptions: OAgentDatabaseOptions,
    execution: OAgentDatabaseAdmissionExecution,
    operation: (database: OAgentDatabase) => T | Promise<T>,
    assertCurrent?: () => void,
    signal?: AbortSignal,
  ): Promise<T> {
    const agentId = normalizeAgentId(inputOptions.agentId);
    const pathname = resolveOAgentSqlitePath({ ...inputOptions, agentId });
    const assertExecutionCurrent = () => {
      execution.assertCurrent();
      if (execution.agentId !== agentId || execution.path !== pathname) {
        throw new Error("Agent runtime admission differs from its captured execution");
      }
      assertCurrent?.();
    };
    const run = () =>
      runAgentDatabaseAsync(
        inputOptions,
        operation,
        assertExecutionCurrent,
        signal,
        undefined,
        execution,
      );
    const scope = getODatabaseMaintenanceScope();
    return scope ? scope.run(run) : run();
  }

  async function runAgentDatabaseAsync<T>(
    inputOptions: OAgentDatabaseOptions,
    operation: (database: OAgentDatabase) => T | Promise<T>,
    assertCurrent?: () => void,
    signal?: AbortSignal,
    prepared?: "native" | "worker",
    execution?: OAgentDatabaseAdmissionExecution,
    onRegistryChange?: AgentDatabaseRequestExecutionSource["onRegistryChange"],
  ): Promise<T> {
    signal?.throwIfAborted();
    assertCurrent?.();
    const options = {
      ...inputOptions,
      env: cloneEnvWithPlatformSemantics(inputOptions.env ?? process.env),
    };
    const agentId = normalizeAgentId(options.agentId);
    const pathname = resolveOAgentSqlitePath({ ...options, agentId });
    assertAgentDatabaseWriteAllowed(pathname);
    options.env.AUROTRONE_STATE_DIR = resolveStateDir(options.env);
    options.path = pathname;
    if (cache.terminal.peek(pathname)) {
      await revalidateAgentDatabaseTerminalOpenAsync(pathname, assertCurrent, signal);
    }
    const cached = cache.databases.get(pathname);
    const schema = getOAgentDatabaseValidationForTransfer({
      agentId,
      path: pathname,
    })?.schema;
    if (
      !prepared &&
      isMainThread &&
      (!cached?.db.isOpen || !schema || Atomics.load(new Int32Array(schema.valid), 0) !== 1) &&
      !cache.pending.has(pathname)
    ) {
      return withWorkerAdmission(
        options,
        assertCurrent,
        signal,
        (preparation) =>
          runAgentDatabaseAsync(
            options,
            operation,
            assertCurrent,
            signal,
            preparation,
            execution,
            onRegistryChange,
          ),
        execution,
        onRegistryChange,
      );
    }
    const existing = cache.pending.get(pathname);
    if (existing?.agentId !== undefined && existing.agentId !== agentId) {
      throw new Error(`Agent database ${pathname} is opening for ${existing.agentId}`);
    }
    if (existing?.controller.signal.aborted) {
      return existing.promise.then(
        () =>
          runAgentDatabaseAsync(
            options,
            operation,
            assertCurrent,
            signal,
            prepared,
            execution,
            onRegistryChange,
          ),
        () =>
          runAgentDatabaseAsync(
            options,
            operation,
            assertCurrent,
            signal,
            prepared,
            execution,
            onRegistryChange,
          ),
      );
    }
    const pending =
      existing ??
      startOAgentDatabaseAdmission(
        options,
        agentId,
        pathname,
        assertCurrent,
        prepared === "worker",
      );
    pending.operations += 1;
    const work = racePromiseWithAbortSignal(pending.promise, signal)
      .then((database) => {
        signal?.throwIfAborted();
        assertAgentDatabaseOperationCurrent(database, options, pending, assertCurrent);
        observeODatabaseMaintenanceResource(database.db);
        return operation(database);
      })
      .finally(() => {
        pending.operations -= 1;
        if (!pending.operations) {
          if (!pending.releaseBorrow) {
            pending.controller.abort(new Error("Agent database admission has no waiting callers"));
          }
          pending.releaseBorrow?.();
        }
      });
    return work;
  }

  function withOAgentDatabaseAdmission<T>(
    inputOptions: OAgentDatabaseOptions,
    withAdmission: OAgentDatabaseWriteAdmission,
    operation: (database: OAgentDatabase) => T | Promise<T>,
  ): Promise<T> {
    const run = () => runAgentDatabaseAdmission(inputOptions, withAdmission, operation);
    const scope = getODatabaseMaintenanceScope();
    return scope ? scope.run(() => scope.track(run())) : run();
  }

  async function runAgentDatabaseAdmission<T>(
    inputOptions: OAgentDatabaseOptions,
    withAdmission: OAgentDatabaseWriteAdmission,
    operation: (database: OAgentDatabase) => T | Promise<T>,
  ): Promise<T> {
    const options = {
      ...inputOptions,
      env: cloneEnvWithPlatformSemantics(inputOptions.env ?? process.env),
    };
    const agentId = normalizeAgentId(options.agentId);
    const pathname = resolveOAgentSqlitePath({ ...options, agentId });
    assertAgentDatabaseWriteAllowed(pathname);
    if (cache.terminal.peek(pathname)) {
      await revalidateAgentDatabaseTerminalOpenAsync(pathname);
    }
    const existing = cache.pending.get(pathname);
    if (existing) {
      if (existing.agentId !== agentId) {
        throw new Error(`Agent database ${pathname} is opening for ${existing.agentId}`);
      }
      try {
        await existing.promise;
      } catch (error) {
        if (!existing.controller.signal.aborted) {
          throw error;
        }
      }
      return withOAgentDatabaseAdmission(options, withAdmission, operation);
    }
    const admission = createOAgentDatabaseAdmission(agentId, pathname);
    const { pending } = admission;
    void pending.promise.catch(() => {});
    pending.operations += 1;
    const steps = openSteps(options, pending);
    let check: SqliteIntegrityCheck | undefined;
    let failure: { error: unknown } | undefined;
    let suspended = false;
    try {
      while (true) {
        const outcome = await withAdmission(async (assertCurrent, validation, integrityRevoked) => {
          suspended = false;
          assertAgentDatabaseOpenAuthority(steps, () => {
            assertCurrent();
            assertOAgentDatabaseAdmissionCurrent(options, pending);
          });
          pending.validation = validation;
          pending.integrityRevoked = integrityRevoked;
          const step = failure ? steps.throw(failure.error) : steps.next();
          if (!step.done) {
            suspended = true;
            return { done: false as const, check: step.value };
          }
          pending.releaseBorrow = retainAgentDatabase(step.value.db);
          admission.complete(step.value);
          const assertOperationCurrent = () =>
            assertAgentDatabaseOperationCurrent(step.value, options, pending, assertCurrent);
          assertOperationCurrent();
          const flushMaintenance =
            isMainThread || isPostgresSqlConnection(step.value.db)
              ? undefined
              : registerDeferredSqliteWalWriteAdmission(step.value.db);
          flushMaintenance?.(assertOperationCurrent);
          const result = await operation(step.value);
          flushMaintenance?.(assertOperationCurrent);
          return { done: true as const, result };
        });
        if (outcome.done) {
          return outcome.result;
        }
        check = outcome.check;
        failure = undefined;
        try {
          pending.controller.signal.throwIfAborted();
          (isMainThread ? runSqliteIntegrityCheckInWorkerSync : runSqliteIntegrityCheckSync)(check);
        } catch (error) {
          failure = { error };
        }
      }
    } catch (error) {
      const failures = [error];
      if (suspended) {
        const cancellation = new Error(`Agent database admission failed: ${pathname}`, {
          cause: error,
        });
        try {
          steps.throw(cancellation);
        } catch (cleanupError) {
          if (cleanupError !== cancellation) {
            failures.push(cleanupError);
          }
        }
      }
      const terminalFailure =
        failures.length === 1
          ? error
          : new AggregateError(failures, "Agent database admission and cleanup failed", {
              cause: error,
            });
      admission.fail(terminalFailure);
      throw terminalFailure;
    } finally {
      pending.operations -= 1;
      if (!pending.operations) {
        pending.releaseBorrow?.();
      }
    }
  }

  function createOAgentDatabaseAdmission(agentId: string, pathname: string) {
    assertAgentDatabaseResourceAdmission({ agentId, path: pathname });
    const completion = createDeferredCore<OAgentDatabase>();
    const pending: PendingAgentDatabaseOpen = {
      agentId,
      path: pathname,
      controller: new AbortController(),
      promise: completion.promise,
      operations: 0,
    };
    cache.pending.set(pathname, pending);
    cache.activePending.add(pending);
    const retire = () => {
      if (cache.pending.get(pathname) === pending) {
        cache.pending.delete(pathname);
      }
      cache.activePending.delete(pending);
    };
    return {
      pending,
      complete: (database: OAgentDatabase) => {
        retire();
        if (
          pending.controller.signal.aborted ||
          cache.databases.get(pathname) !== database ||
          !database.db.isOpen
        ) {
          const error =
            pending.controller.signal.reason ??
            new Error(`Agent database closed before admission completed: ${pathname}`);
          completion.reject(error);
          throw error;
        }
        completion.resolve(database);
      },
      fail: (error: unknown) => {
        retire();
        completion.reject(error);
      },
    };
  }

  function assertOAgentDatabaseAdmissionCurrent(
    options: OAgentDatabaseOptions,
    pending: PendingAgentDatabaseOpen,
  ): void {
    const pathname = pending.path;
    pending.controller.signal.throwIfAborted();
    assertAgentDatabaseAdmitted(pending.agentId, { env: options.env });
    if (cache.pending.get(pathname) !== pending) {
      throw new Error(`Agent database open was replaced: ${pathname}`);
    }
    assertAgentCreationClaimCurrent(options);
    getAgentDeletionDatabaseCleanup(options)?.assertCurrent();
    pending.assertHeld?.();
  }

  function startOAgentDatabaseAdmission(
    options: OAgentDatabaseOptions,
    agentId: string,
    pathname: string,
    assertCurrent?: () => void,
    workerPrepared = false,
  ): PendingAgentDatabaseOpen {
    const admission = createOAgentDatabaseAdmission(agentId, pathname);
    const { pending } = admission;
    pending.workerPrepared = workerPrepared;
    const operation = openSteps(options, pending);
    void (async () => {
      assertAgentDatabaseOpenAuthority(operation, assertCurrent);
      let step = operation.next();
      while (!step.done) {
        let failure: unknown;
        let failed = false;
        try {
          await assertSqliteIntegrityInWorker(
            pathname,
            AUROTRONE_SQLITE_BUSY_TIMEOUT_MS,
            pending.controller.signal,
            undefined,
            step.value.timing,
            {
              check: step.value.check,
              schemaOnly: step.value.schemaOnly,
              tables: step.value.tables,
            },
          );
        } catch (error) {
          failure = error;
          failed = true;
        }
        assertAgentDatabaseOpenAuthority(operation, () => {
          assertOAgentDatabaseAdmissionCurrent(options, pending);
          assertCurrent?.();
        });
        step = failed ? operation.throw(failure) : operation.next();
      }
      pending.releaseBorrow = retainAgentDatabase(step.value.db);
      return step.value;
    })()
      .then(admission.complete, admission.fail)
      .catch(admission.fail);
    return pending;
  }

  return {
    openOAgentDatabase,
    openOAgentDatabaseInWorker,
    runOAgentWriteTransaction,
    withOAgentDatabaseAsync,
    withOAgentDatabaseRuntime,
    withOAgentDatabaseRuntimeFromExecution,
    withOAgentDatabaseAdmission,
  };
}
