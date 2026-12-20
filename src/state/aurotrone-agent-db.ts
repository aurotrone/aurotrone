import path from "node:path";
import { isMainThread } from "node:worker_threads";
import { resolveStateDir } from "../config/paths.js";
import { assertEngineStoreExecutionAllowed } from "../infra/database-engine/admission-scope.js";
import { isGatewayExternallySupervised } from "../infra/gateway-supervision.js";
import { enableNodeSqliteKyselyStatementCache } from "../infra/kysely-sync.js";
import {
  openNodeSqliteDatabase,
  resolveExistingSqliteFileUri,
  supportsNodeSqliteExtensionLoading,
} from "../infra/node-sqlite.js";
import { registerProcessExitCleanup } from "../infra/process-exit-cleanup.js";
import {
  isPostgresSqlConnection,
  sqlPublicationAnchor,
  type EngineConnection,
} from "../infra/sql-connection.js";
import { readSqliteDatabaseIntegrityVerification } from "../infra/sqlite-database-admission.js";
import { quarantineOrphanedSqliteSidecars } from "../infra/sqlite-files.js";
import {
  isTerminalSqliteIntegrityError,
  type SqliteIntegrityDiagnostics,
  type SqliteIntegrityOperation,
} from "../infra/sqlite-integrity.js";
import { admitSqliteSchema } from "../infra/sqlite-schema-facts.js";
import {
  isSqliteSchemaVersionError,
  readSqliteWriterAppVersion,
} from "../infra/sqlite-user-version.js";
import { prepareSqliteDatabaseDirectory } from "../infra/sqlite-wal-filesystem.js";
import { createSqliteWalReclamationResult } from "../infra/sqlite-wal-reclamation.js";
import {
  configureSqliteConnectionPragmas,
  configureSqlitePreSchemaPragmas,
  type SqliteWalMaintenance,
} from "../infra/sqlite-wal.js";
import { SqliteWorkerOpenRefusedError } from "../infra/sqlite-worker-contract.js";
import { assertExistingDatabaseIdentity } from "../infra/sqlite-worker-identity.js";
import { requestSqliteWorkerOperationAdmission } from "../infra/sqlite-worker-operation-admission.js";
import { normalizeAgentId } from "../routing/session-key.js";
import { VERSION } from "../version.js";
import {
  assertAgentCreationClaimCurrent,
  registerAgentCreationClaimHandle,
  reserveAgentCreationClaimAdmission,
} from "./agent-creation-claim.js";
import {
  AgentDatabaseAdmissionError,
  assertAgentDatabaseAdmitted,
  classifyAgentDatabaseFailure,
} from "./agent-database-admission.js";
import {
  getAgentDeletionDatabaseCleanup,
  registerAgentDeletionDatabaseCleanup,
} from "./agent-deletion-cleanup.js";
import { assertCanonicalSessionValidationSchema } from "./o-agent-canonical-validation-schema.js";
import { createOAgentDatabaseAdmissionOwner } from "./o-agent-db-admission.js";
import {
  getOAgentDatabaseIfOpen,
  retainAgentDatabase,
} from "./o-agent-db-borrower.js";
import type {
  OAgentDatabase,
  OAgentDatabaseOptions,
  OAgentDatabaseRegistrationObserver,
  OAgentDatabaseRepairAdmission,
} from "./o-agent-db-contract.js";
import { agentEngineInput, openAgentEngineStore } from "./o-agent-db-engine.js";
import {
  assertOAgentDatabaseIdentity,
  registerOAgentDatabaseIdentity,
} from "./o-agent-db-identity.js";
import { readAgentDatabaseLeaseProvenance } from "./o-agent-db-lease-provenance.js";
import {
  hasAgentDatabaseMaintenanceAuthority,
  assertOAgentDatabaseLease,
  claimOAgentDatabaseLease,
  recordOAgentDatabaseAdmission,
  releaseOAgentDatabaseLease,
  type OAgentIntegrityVerificationReceiver,
  type prepareOAgentDatabaseWorkerLease,
} from "./o-agent-db-lease.js";
import {
  agentDatabaseLifecycle as cache,
  startAgentDatabaseOpenTiming,
  recordOAgentDatabaseOpenFailure,
  closeCachedOAgentDatabase,
  createAgentDatabaseScopeOwnedClose,
  closeMaintenanceAgentDatabase,
  closeOAgentDatabaseByPathAsync,
  closeOAgentDatabases,
  refreshAgentDatabaseIdleTimer,
  registerAgentDatabaseHandle,
  retainFailedAgentDatabaseClose,
  revokePendingAgentDatabaseOpen,
  type PendingAgentDatabaseOpen,
} from "./o-agent-db-lifecycle.js";
import { ensureOAgentDatabasePermissions } from "./o-agent-db-permissions.js";
import { closeIdleOAgentDatabaseReadOnly } from "./o-agent-db-readonly-scope.js";
import { hasRegisteredOAgentDatabasePath } from "./o-agent-db-registry-listing.js";
import { registerOAgentDatabase } from "./o-agent-db-registry.js";
import {
  assertAgentDatabaseResourceAdmission,
  matchesAgentDatabaseReadCandidatePath,
  type OAgentDatabaseReadCandidateResource,
} from "./o-agent-db-resources.js";
import { agentDatabaseIntegrityBeforeMutationSteps } from "./o-agent-db-schema-admission.js";
import {
  assertCanonicalAgentPersistenceVersion,
  assertCurrentAgentSchemaMetadata,
  assertExistingAgentSchemaOwner,
  assertSupportedAgentSchemaVersion,
  readExistingAgentSchemaMeta,
} from "./o-agent-db-schema-helpers.js";
import { ensureOAgentSchema } from "./o-agent-db-schema.js";
import { revalidateAgentDatabaseTerminalOpen } from "./o-agent-db-terminal.js";
import {
  adoptOAgentDatabaseValidation,
  adoptOAgentDatabaseSchema,
  getOAgentDatabaseValidation,
  invalidateOAgentDatabaseValidation,
  publishOAgentDatabaseSchema,
  hasRevokedOAgentDatabaseValidation,
  setOAgentDatabaseValidation,
} from "./o-agent-db-validation-cache.js";
import { resolveOAgentSqlitePath } from "./o-agent-db.paths.js";
import { registerOAgentWalMaintenance } from "./o-agent-db.wal.js";
import {
  clearODatabaseQuarantine,
  readODatabaseQuarantineFailure,
} from "./o-quarantine-store.js";
import { getODatabaseMaintenanceScope } from "./o-state-db-async-lifecycle.js";
import type { OStateDatabaseOptions } from "./o-state-db-contract.js";
import { AUROTRONE_SQLITE_BUSY_TIMEOUT_MS } from "./o-state-db.js";
import { resolveOStateSqlitePath } from "./o-state-db.paths.js";

export {
  AUROTRONE_AGENT_SCHEMA_VERSION,
  type OAgentDatabase,
  type OAgentDatabaseOptions,
} from "./o-agent-db-contract.js";
export { deferOAgentPostCommitPublication } from "./o-agent-db-lifecycle.js";
export {
  listORegisteredAgentDatabases,
  readOAgentDatabaseRegistryToken,
} from "./o-agent-db-registry.js";
export { ensureOAgentDatabaseSchema } from "./o-agent-db-schema.js";
export {
  isIncognitoOAgentSqlitePath,
  resolveIncognitoOAgentSqlitePath,
  resolveOAgentSqlitePath,
} from "./o-agent-db.paths.js";

export function clearOAgentDatabaseOpenFailure(
  pathname: string,
  options: OStateDatabaseOptions = {},
): boolean {
  const resolvedPath = path.resolve(pathname);
  const cleared = clearODatabaseQuarantine(resolvedPath, { env: options.env });
  cache.terminal.clear(resolvedPath);
  return cleared;
}

export type { OAgentDatabaseWriteAdmission } from "./o-agent-db-admission.js";
export const {
  openOAgentDatabase,
  openOAgentDatabaseInWorker,
  runOAgentWriteTransaction,
  withOAgentDatabaseAsync,
  withOAgentDatabaseRuntime,
  withOAgentDatabaseRuntimeFromExecution,
  withOAgentDatabaseAdmission,
} = createOAgentDatabaseAdmissionOwner(openOAgentDatabaseSteps);

function* openOAgentDatabaseSteps(
  options: OAgentDatabaseOptions,
  pending?: PendingAgentDatabaseOpen,
  preparedLease?: ReturnType<typeof prepareOAgentDatabaseWorkerLease>,
  registrationObserver?: OAgentDatabaseRegistrationObserver,
  repairAdmission?: OAgentDatabaseRepairAdmission,
): SqliteIntegrityOperation<OAgentDatabase> {
  const engineInput = agentEngineInput();
  const integrityCheck = engineInput
    ? undefined
    : (repairAdmission?.integrityCheck ??
      getODatabaseMaintenanceScope()?.sqliteIntegrityCheck);
  if (engineInput) {
    assertEngineStoreExecutionAllowed();
  }
  const agentId = normalizeAgentId(options.agentId);
  assertAgentDatabaseAdmitted(agentId, { env: options.env });
  const databaseOptions = { ...options, agentId };
  const pathname = resolveOAgentSqlitePath(databaseOptions);
  const existingIdentity = preparedLease?.existingIdentity ?? repairAdmission?.expectedIdentity;
  const assertCurrent = (database?: Pick<OAgentDatabase, "db" | "path">) => {
    repairAdmission?.assertCurrent?.();
    if (existingIdentity) {
      if (database) {
        assertOAgentDatabaseIdentity(database, existingIdentity);
      } else {
        assertExistingDatabaseIdentity(pathname, existingIdentity.key, existingIdentity.birthtime);
      }
    }
  };
  assertCurrent();
  assertAgentCreationClaimCurrent(databaseOptions);
  getAgentDeletionDatabaseCleanup(databaseOptions)?.assertCurrent();
  const opened = getOAgentDatabaseIfOpen(databaseOptions);
  if (opened) {
    assertCurrent(opened);
    if (preparedLease) {
      throw new Error("A prepared Worker lease cannot adopt an existing agent database handle");
    }
    if (pending?.workerPrepared) {
      adoptOAgentDatabaseSchema(opened, true, true);
    }
    return opened;
  }
  assertAgentDatabaseResourceAdmission({ agentId, path: pathname });
  if (!pending) {
    revokePendingAgentDatabaseOpen(pathname);
  }
  const cached = cache.databases.get(pathname);
  const allowExtension = !process.permission && supportsNodeSqliteExtensionLoading();
  if (!existingIdentity) {
    quarantineOrphanedSqliteSidecars(pathname);
  }
  revalidateAgentDatabaseTerminalOpen(pathname);
  const persistedFailure = readODatabaseQuarantineFailure("agent", pathname, {
    env: databaseOptions.env,
  });
  if (persistedFailure) {
    recordOAgentDatabaseOpenFailure(pathname, persistedFailure);
    throw persistedFailure;
  }
  if (cached) {
    closeCachedOAgentDatabase(cached);
    cache.databases.delete(pathname);
    cache.failures.delete(pathname);
  }
  const leaseEnvironment = {
    ...(options.env ?? process.env),
    AUROTRONE_STATE_DIR: resolveStateDir(options.env ?? process.env),
    ...(isGatewayExternallySupervised(options.env ?? process.env)
      ? { AUROTRONE_SUPERVISOR_MODE: "external" }
      : {}),
  };
  if (
    preparedLease &&
    (preparedLease.receipt.agentId !== agentId || preparedLease.receipt.path !== pathname)
  ) {
    throw new Error("Prepared agent database lease belongs to another store");
  }
  let reuseIntegrity = false;
  let liveOwnerProvenance: string | undefined;
  const diagnostics: SqliteIntegrityDiagnostics = {};
  const validation = pending?.validation ?? preparedLease?.validation;
  const captureVerification: OAgentIntegrityVerificationReceiver = (
    runtimeIntegrityAllowed,
    admittedFileProvenance,
  ) => {
    reuseIntegrity = runtimeIntegrityAllowed;
    liveOwnerProvenance = admittedFileProvenance;
  };
  const releaseOptions = { env: leaseEnvironment, initializationAgentPaths: [pathname] };
  assertCurrent();
  const leaseId = preparedLease
    ? preparedLease.claim(captureVerification)
    : claimOAgentDatabaseLease(
        { agentId, path: pathname, env: leaseEnvironment },
        undefined,
        captureVerification,
      );
  if (pending) {
    pending.assertHeld = () =>
      assertOAgentDatabaseLease(leaseId, {
        agentId,
        path: pathname,
        env: leaseEnvironment,
      });
  }
  const finishPhase = startAgentDatabaseOpenTiming(
    agentId,
    pathname,
    pending ? "async" : "sync",
    diagnostics,
  );
  let openedDb: EngineConnection | undefined;
  let openedDatabase: OAgentDatabase | undefined;
  let openedWalMaintenance: SqliteWalMaintenance | undefined;
  let releaseCreationAdmission: (() => void) | undefined;
  try {
    assertCurrent();
    if (preparedLease && !isMainThread) {
      try {
        requestSqliteWorkerOperationAdmission({
          stage: "prepare",
          facts: { kind: "agent-validation-start", lease: preparedLease.receipt },
        });
      } catch (error) {
        throw new SqliteWorkerOpenRefusedError(error);
      }
    }
    if (!existingIdentity) {
      ensureOAgentDatabasePermissions(pathname, databaseOptions);
      prepareSqliteDatabaseDirectory(pathname);
    }
    closeIdleOAgentDatabaseReadOnly(pathname);
    const db = openNodeSqliteDatabase(
      existingIdentity ? resolveExistingSqliteFileUri(pathname) : pathname,
      { allowExtension, timeout: engineInput ? undefined : AUROTRONE_SQLITE_BUSY_TIMEOUT_MS },
    );
    openedDb = db;
    let selected: EngineConnection = db;
    registerOAgentDatabaseIdentity(db, resolveOStateSqlitePath(leaseEnvironment));
    assertCurrent({ db, path: pathname });
    if (existingIdentity) {
      ensureOAgentDatabasePermissions(pathname, databaseOptions);
    }
    db.enableLoadExtension(false);
    enableNodeSqliteKyselyStatementCache(db);
    if (preparedLease) {
      db.exec("PRAGMA temp_store = FILE");
    }
    finishPhase("open");
    const validationDatabase = { db, path: pathname, agentId };
    if (validation && !engineInput) {
      adoptOAgentDatabaseValidation(validationDatabase, validation);
    }
    let isValidatedReopen = Boolean(getOAgentDatabaseValidation(validationDatabase));
    const reuseAdmittedIntegrity =
      reuseIntegrity || (pending?.workerPrepared === true && pending.integrityRevoked !== true);
    let reusedSchema = false;
    let walMaintenance: SqliteWalMaintenance;
    try {
      if (engineInput) {
        if (pending) {
          releaseCreationAdmission = reserveAgentCreationClaimAdmission(
            pending,
            databaseOptions,
            async () => {
              await closeOAgentDatabaseByPathAsync(pathname, agentId);
            },
          );
        }
        selected = openAgentEngineStore(db, agentId, pathname, false, (connection, error) => {
          selected = openedDb = connection;
          throw error;
        });
        openedDb = selected;
        walMaintenance = {
          checkpoint: () => false,
          stop: async () => {},
          reclaimFreePages: createSqliteWalReclamationResult,
          close: () => true,
        };
        setOAgentDatabaseValidation({ db: selected, path: pathname, agentId });
        isValidatedReopen = true;
        reusedSchema = true;
      } else {
        reusedSchema = adoptOAgentDatabaseSchema(
          validationDatabase,
          reuseAdmittedIntegrity,
          pending?.workerPrepared,
        );
        if (!reusedSchema) {
          admitSqliteSchema(db, (userVersion) => {
            assertSupportedAgentSchemaVersion(db, pathname, userVersion);
          });
        }
        const existingSchema = readExistingAgentSchemaMeta(db);
        assertExistingAgentSchemaOwner(existingSchema, agentId, pathname);
        if (reusedSchema) {
          assertCurrentAgentSchemaMetadata(existingSchema, agentId, pathname);
        }
        if (pending) {
          releaseCreationAdmission = reserveAgentCreationClaimAdmission(
            pending,
            databaseOptions,
            async () => {
              await closeOAgentDatabaseByPathAsync(pathname, agentId);
            },
          );
        }
        diagnostics.integrityGateReason =
          preparedLease?.integrityRevoked === true ||
          pending?.integrityRevoked === true ||
          hasRevokedOAgentDatabaseValidation(pathname, validation)
            ? "revoked"
            : reuseIntegrity
              ? "no-proof"
              : "lease-class";
        let verification: { verifiedAt: number } | undefined;
        if (diagnostics.integrityGateReason === "revoked") {
          isValidatedReopen = false;
          reusedSchema = false;
        } else if (reuseIntegrity) {
          verification = readSqliteDatabaseIntegrityVerification(db);
        }
        const requiresCurrentVersionConvergence = yield* agentDatabaseIntegrityBeforeMutationSteps(
          db,
          agentId,
          pathname,
          {
            runtimeAdmission: true,
            diagnostics,
            verification,
            reuseRuntimeIntegrity:
              (isValidatedReopen && reuseAdmittedIntegrity) ||
              (diagnostics.integrityGateReason === "lease-class" &&
                liveOwnerProvenance !== undefined &&
                readAgentDatabaseLeaseProvenance(pathname) === liveOwnerProvenance),
            admittedSchema: reusedSchema,
            integrityCheck,
            integrityTables: repairAdmission?.integrityTables ?? [],
          },
        );
        assertCurrent(validationDatabase);
        if (!diagnostics.integrityGateOutcome || diagnostics.integrityGateOutcome === "cached") {
          delete diagnostics.integrityGateReason;
        }
        if (isValidatedReopen && (!existingSchema || requiresCurrentVersionConvergence)) {
          invalidateOAgentDatabaseValidation(pathname, "a reopen that must converge");
          isValidatedReopen = false;
        }
        assertCanonicalAgentPersistenceVersion(db, pathname);
        finishPhase("validation");
        configureSqlitePreSchemaPragmas(db, {
          busyTimeoutMs: AUROTRONE_SQLITE_BUSY_TIMEOUT_MS,
        });
        walMaintenance = configureSqliteConnectionPragmas(db, {
          busyTimeoutMs: AUROTRONE_SQLITE_BUSY_TIMEOUT_MS,
          autoCheckpointPages: 0,
          databaseLabel: `o-agent:${agentId}`,
          databasePath: pathname,
          foreignKeys: true,
          synchronous: "NORMAL",
        });
        openedWalMaintenance = walMaintenance;
        finishPhase("configuration");
        assertCurrent(validationDatabase);
        if (
          !existingSchema ||
          requiresCurrentVersionConvergence ||
          (!isValidatedReopen && readSqliteWriterAppVersion(db) !== VERSION)
        ) {
          ensureOAgentSchema(
            db,
            agentId,
            pathname,
            undefined,
            undefined,
            undefined,
            false,
            integrityCheck,
          );
        }
        finishPhase("schema");
        selected = openAgentEngineStore(db, agentId, pathname);
      }
    } catch (err) {
      if (diagnostics.integrityGateOutcome === "failed") {
        finishPhase("validation");
      }
      openedWalMaintenance?.close();
      if (selected.isOpen) {
        selected.close();
      }
      if (isPostgresSqlConnection(selected) && db.isOpen) {
        db.close();
      }
      const current = cache.databases.get(pathname);
      if (!current || current.db === db) {
        invalidateOAgentDatabaseValidation(pathname, "a failed open");
      }
      const refused = classifyAgentDatabaseFailure(agentId, pathname, err, databaseOptions);
      if (
        !(refused instanceof AgentDatabaseAdmissionError) &&
        err instanceof Error &&
        (isSqliteSchemaVersionError(err) || isTerminalSqliteIntegrityError(err))
      ) {
        recordOAgentDatabaseOpenFailure(pathname, err);
      }
      throw refused;
    }
    assertCurrent({ db: selected, path: pathname });
    ensureOAgentDatabasePermissions(pathname, databaseOptions);
    if (!reusedSchema) {
      admitSqliteSchema(db);
      assertCanonicalSessionValidationSchema(db);
    }
    const database = { agentId, db: selected, path: pathname, walMaintenance };
    openedDatabase = database;
    if (hasAgentDatabaseMaintenanceAuthority()) {
      throw new Error(
        "Agent database maintenance is in progress; retry after aurotrone doctor --fix completes.",
      );
    }
    registerAgentDeletionDatabaseCleanup(database, databaseOptions)?.registerClose(
      createAgentDatabaseScopeOwnedClose(database, "Agent deletion cleanup"),
    );
    registerAgentCreationClaimHandle(database, databaseOptions)?.registerClose(
      createAgentDatabaseScopeOwnedClose(database, "Agent creation claim"),
    );
    if (
      !isValidatedReopen ||
      !hasRegisteredOAgentDatabasePath(database, { env: options.env })
    ) {
      assertCurrent(database);
      registerOAgentDatabase(
        {
          agentId,
          path: pathname,
          env: options.env,
          schemaVersion: readExistingAgentSchemaMeta(selected)?.schemaVersion ?? undefined,
          admittedDb:
            integrityCheck === "quick" && diagnostics.integrityGateOutcome !== "pending"
              ? undefined
              : selected,
        },
        registrationObserver,
      );
    } else if (!reusedSchema) {
      publishOAgentDatabaseSchema(database);
    }
    cache.terminal.clear(pathname);
    cache.unregisterExitClose ??= registerProcessExitCleanup(closeOAgentDatabases);
    finishPhase("registration");
    registerAgentDatabaseHandle(database, leaseId, leaseEnvironment);
    assertCurrent(database);
    recordOAgentDatabaseAdmission(leaseId, {
      agentId,
      path: pathname,
      env: leaseEnvironment,
    });
    refreshAgentDatabaseIdleTimer(database);
    if (isMainThread) {
      registerOAgentWalMaintenance(database, leaseEnvironment);
    }
    getODatabaseMaintenanceScope()?.own(database.db, "agent-handles", () =>
      closeMaintenanceAgentDatabase(database),
    );
    releaseCreationAdmission?.();
    return database;
  } catch (error) {
    const deferLeaseRelease =
      preparedLease !== undefined && !isMainThread && error instanceof SqliteWorkerOpenRefusedError;
    let closeError: unknown;
    if (openedDatabase) {
      try {
        closeCachedOAgentDatabase(openedDatabase);
      } catch (caught) {
        closeError = caught;
      }
    }
    if (openedDb && (openedDb.isOpen || sqlPublicationAnchor(openedDb).isOpen)) {
      const successor = cache.databases.get(pathname);
      if (pending && successor && successor.db !== openedDb) {
        const retainedDb = openedDb;
        retainFailedAgentDatabaseClose(agentId, pathname, () => {
          openedWalMaintenance?.close();
          if (retainedDb.isOpen) {
            retainedDb.close();
          }
          const anchor = sqlPublicationAnchor(retainedDb);
          if (isPostgresSqlConnection(retainedDb) && anchor.isOpen) {
            anchor.close();
          }
          releaseOAgentDatabaseLease(leaseId, releaseOptions);
        });
        throw error;
      }
      invalidateOAgentDatabaseValidation(pathname, "an open that retained its database");
      const retainedDatabase =
        openedDatabase ??
        ({
          agentId,
          db: openedDb,
          path: pathname,
          walMaintenance: openedWalMaintenance ?? {
            checkpoint: () => false,
            stop: async () => {},
            reclaimFreePages: createSqliteWalReclamationResult,
            close: () => false,
          },
        } satisfies OAgentDatabase);
      cache.databases.set(pathname, retainedDatabase);
      refreshAgentDatabaseIdleTimer(retainedDatabase);
      cache.leases.set(pathname, { leaseId, env: leaseEnvironment });
      cache.failures.set(pathname, closeError ?? error);
      getODatabaseMaintenanceScope()?.own(retainedDatabase.db, "agent-handles", () =>
        closeMaintenanceAgentDatabase(retainedDatabase),
      );
      cache.unregisterExitClose ??= registerProcessExitCleanup(closeOAgentDatabases);
    } else if (!deferLeaseRelease) {
      const closeOutcome = error instanceof SqliteWorkerOpenRefusedError ? "read-only" : undefined;
      try {
        releaseOAgentDatabaseLease(leaseId, releaseOptions, closeOutcome);
      } catch (releaseError) {
        retainFailedAgentDatabaseClose(agentId, pathname, () =>
          releaseOAgentDatabaseLease(leaseId, releaseOptions, closeOutcome),
        );
        throw releaseError;
      }
    }
    throw closeError ?? error;
  }
}

export function borrowOAgentDatabase(options: OAgentDatabaseOptions): {
  db: EngineConnection;
  release: () => void;
} {
  const { db } = openOAgentDatabase(options);
  return { db, release: retainAgentDatabase(db) };
}

export function isOAgentDatabaseOpen(pathname: string): boolean {
  return cache.databases.get(path.resolve(pathname))?.db.isOpen === true;
}

export function retainOAgentDatabaseReadCandidates(
  candidates: readonly Pick<OAgentDatabaseReadCandidateResource, "path" | "scope">[],
  env: NodeJS.ProcessEnv,
): { databases: readonly OAgentDatabase[]; release: () => void } {
  const retained: Array<{ database: OAgentDatabase; release: () => void }> = [];
  const release = () => {
    for (const reader of retained.toReversed()) {
      reader.release();
    }
  };
  try {
    for (const database of cache.databases.values()) {
      if (
        !database.db.isOpen ||
        database.db.isTransaction ||
        !candidates.some((candidate) =>
          matchesAgentDatabaseReadCandidatePath(candidate, database.path),
        )
      ) {
        continue;
      }
      let admitted: OAgentDatabase | undefined;
      try {
        admitted = getOAgentDatabaseIfOpen({
          agentId: database.agentId,
          path: database.path,
          env,
        });
      } catch {
        continue;
      }
      if (admitted === database) {
        retained.push({ database, release: retainAgentDatabase(database.db) });
      }
    }
    return { databases: retained.map(({ database }) => database), release };
  } catch (error) {
    release();
    throw error;
  }
}

export {
  closeOAgentDatabaseByPath,
  closeOAgentDatabaseByPathAsync,
  closeOAgentDatabasesForTest,
  closeOAgentDatabasesAsync,
  settleOAgentDatabaseWorkerClose,
} from "./o-agent-db-lifecycle.js";

export { getOAgentDatabaseIfOpen } from "./o-agent-db-borrower.js";
export { inspectOAgentDatabaseOwner } from "./o-agent-db-owner-read.js";
