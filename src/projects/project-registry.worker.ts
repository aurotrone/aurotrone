import type { EngineConnection } from "../infra/sql-connection.js";
import { runOStateWriteTransaction } from "../state/o-state-db.js";
import { assertOStateLeasesWorkerOwnedInTransaction } from "../state/o-state-lease-worker.js";
import type { OStateLeaseIdentity } from "../state/o-state-lease.types.js";
import type {
  WorkerOperationContext,
  WorkerOperationHandlers,
} from "../state/worker-operation-registry.js";
import {
  ensureProjectRegistrySchema,
  insertProjectRegistryInDatabase,
  removeProjectCheckoutReferenceInDatabase,
  removeProjectRegistryInDatabase,
  renameProjectRegistryInDatabase,
  resolveProjectCloneRefreshOwnerInDatabase,
  resolveRecordedProjectByRootInDatabase,
  resolveProjectRegistryInDatabase,
} from "./project-registry.kernel.js";
import type { ProjectRegistryInsert } from "./project-registry.types.js";

function checkoutTransaction<Project extends { repoRoot: string }, Output>(
  operationLabel: string,
  operation: (db: EngineConnection, project: Project) => Output,
) {
  return (
    { project, leases }: { project: Project; leases: readonly OStateLeaseIdentity[] },
    { open, stateOptions }: WorkerOperationContext,
  ): Output => {
    const database = open();
    const options = { database, ...stateOptions() };
    ensureProjectRegistrySchema(options);
    return runOStateWriteTransaction(
      ({ db }) => {
        const lease = leases[0];
        if (lease?.scope !== "projects.checkout" || lease.key !== project.repoRoot) {
          throw new Error("Project registry write requires its checkout lifecycle lease");
        }
        assertOStateLeasesWorkerOwnedInTransaction(db, leases);
        const result = operation(db, project);
        assertOStateLeasesWorkerOwnedInTransaction(db, leases, "commit");
        return result;
      },
      options,
      { operationLabel },
    );
  };
}

function registryDatabase({ open, stateOptions }: WorkerOperationContext): EngineConnection {
  const database = open();
  ensureProjectRegistrySchema({ database, ...stateOptions() });
  return database.db;
}

export const projectRegistryOperations = {
  "projects.findByRoot": (
    input: { repoRoot: string; source?: ProjectRegistryInsert["source"] },
    context,
  ) =>
    resolveRecordedProjectByRootInDatabase(registryDatabase(context), input.repoRoot, input.source),
  "projects.resolve": (input: { id: string }, context) =>
    resolveProjectRegistryInDatabase(registryDatabase(context), input.id),
  "projects.insert": checkoutTransaction(
    "projects.registry.insert",
    insertProjectRegistryInDatabase,
  ),
  "projects.remove": checkoutTransaction(
    "projects.registry.remove",
    removeProjectRegistryInDatabase,
  ),
  "projects.rename": checkoutTransaction(
    "projects.registry.rename",
    renameProjectRegistryInDatabase,
  ),
  "projects.resolveRefreshOwner": checkoutTransaction(
    "projects.registry.refresh-owner.resolve",
    resolveProjectCloneRefreshOwnerInDatabase,
  ),
  "projects.removeCheckoutReference": checkoutTransaction(
    "projects.registry.checkout-reference.remove",
    removeProjectCheckoutReferenceInDatabase,
  ),
} satisfies WorkerOperationHandlers;
