import { DEFAULT_BOOTSTRAP_FILENAME } from "../agents/workspace-bootstrap-policy.js";
import { captureWorkspaceStateReceipt } from "../agents/workspace-state-publication.js";
import {
  readWorkspaceStateSnapshotForDirectoryInDatabase,
  replaceWorkspaceAttestationInDatabase,
} from "../agents/workspace-state-store.kernel.js";
import {
  mergeWorkspaceSetupStateInDatabase,
  rollbackWorkspaceBootstrapSeedInDatabase,
} from "../agents/workspace-state-store.worker.js";
import type { OStateDatabase } from "../state/o-state-db-contract.js";
import { assertOStateLeasesWorkerOwnedInTransaction } from "../state/o-state-lease-worker.js";
import type { WorkerWriteOperationContext } from "../state/worker-operation-registry.js";
import type { TemplateAddStateCommand } from "./add-state-worker-contract.js";

export function executeTemplateAddStateCommand(
  command: TemplateAddStateCommand,
  { write, writeAdmitted }: WorkerWriteOperationContext,
) {
  const apply = (database: OStateDatabase) =>
    captureWorkspaceStateReceipt(database.db, () => {
      if (command.type === "templates.add.rollbackBootstrapSeed") {
        return rollbackWorkspaceBootstrapSeedInDatabase(
          database,
          command.input.workspaceDir,
          command.input.bootstrapSeededAt,
        );
      }
      const { workspaceDir, bootstrapSha256 } = command.input;
      const snapshot = readWorkspaceStateSnapshotForDirectoryInDatabase({ workspaceDir, database });
      const generatedHashes = new Map(snapshot.attestation?.generatedHashes);
      generatedHashes.set(DEFAULT_BOOTSTRAP_FILENAME, bootstrapSha256);
      replaceWorkspaceAttestationInDatabase(database, {
        workspaceDir,
        attestedAtMs: Date.now(),
        generatedHashes,
      });
      return mergeWorkspaceSetupStateInDatabase(
        database,
        command.input.workspaceDir,
        { bootstrapSeededAt: command.input.bootstrapSeededAt },
        command.input.nowMs,
      );
    });
  const { leases } = command.input;
  if (leases) {
    return write((database) => {
      assertOStateLeasesWorkerOwnedInTransaction(database.db, leases);
      const result = apply(database);
      assertOStateLeasesWorkerOwnedInTransaction(database.db, leases, "commit");
      return result;
    });
  }
  return writeAdmitted(apply, { transactionEnvironment: "process" });
}
