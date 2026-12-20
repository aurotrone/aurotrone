import type {
  AgentDeletionInput,
  AgentDeletionJournalTransport,
} from "../state/agent-deletion-journal-transport.js";
import {
  readAgentDeletionJournalAsync,
  type AgentDeletionJournalEntry,
  type AgentDeletionJournalCleanupPath,
} from "../state/agent-deletion-journal.js";
import type { AgentDeletionWorkerAuthority } from "../state/agent-deletion-worker.types.js";
import type { OStateWorkerLeaseContext } from "../state/o-state-lease-context.js";
import { withOStateLeaseRemoteAdmission } from "../state/o-state-lease-worker-owner.js";
import type { OStateWorkerContext } from "../state/o-state-worker-context.types.js";
import { AgentDeletionCommitUncertainError } from "./agent-deletion-errors.js";

type RemoteJournalOwner = {
  lease: OStateWorkerLeaseContext;
  context: OStateWorkerContext;
  transport: AgentDeletionJournalTransport;
  assertCurrent: () => void;
};

export async function beginRemoteAgentDeletionJournal(
  owner: RemoteJournalOwner,
  entry: AgentDeletionInput,
  operationId: string,
) {
  owner.assertCurrent();
  const previousEntry = await readAgentDeletionJournalAsync(entry.agentId, {
    path: owner.context.admission.databasePath,
    env: owner.context.environment,
  });
  owner.assertCurrent();
  const journal = await withOStateLeaseRemoteAdmission(
    owner.lease,
    owner.context.admission.databasePath,
    (authority) =>
      owner.transport(
        { kind: "begin", entry, operationId, expectedJournal: previousEntry ?? null },
        authority,
      ),
  );
  if (
    !journal ||
    journal.agentId !== entry.agentId ||
    journal.operationId !== operationId ||
    journal.cleanupCompleted
  ) {
    throw new AgentDeletionCommitUncertainError("Gateway returned a different deletion journal");
  }
  owner.assertCurrent();
  return { entry: journal, previousEntry };
}

export async function rollbackRemoteAgentDeletionJournal(
  owner: RemoteJournalOwner,
  agentId: string,
  operationId: string,
): Promise<void> {
  owner.assertCurrent();
  const journal = await readAgentDeletionJournalAsync(agentId, {
    path: owner.context.admission.databasePath,
    env: owner.context.environment,
  });
  owner.assertCurrent();
  if (!journal || journal.operationId !== operationId || journal.cleanupCompleted) {
    throw new Error(`Agent ${agentId} deletion lost its journal before rollback.`);
  }
  const result = await withOStateLeaseRemoteAdmission(
    owner.lease,
    owner.context.admission.databasePath,
    (authority) => owner.transport({ kind: "rollback", journal }, authority),
  );
  if (result !== null) {
    throw new AgentDeletionCommitUncertainError("Gateway rollback returned a journal");
  }
  owner.assertCurrent();
}

export function fenceAgentDeletionJournalPaths(
  owner: AgentDeletionWorkerAuthority,
  journal: AgentDeletionJournalEntry,
  paths:
    | { kind: "database"; paths: string[] }
    | { kind: "cleanup"; paths: AgentDeletionJournalCleanupPath[] },
): Promise<void> {
  return owner.runWithWorker(
    (scope, guard) => scope.execute({ type: "agentDeletion.fencePaths", input: { guard, paths } }),
    {
      onCommitted: () => {
        if (paths.kind === "database") {
          journal.databasePaths = paths.paths;
        } else {
          journal.cleanupPaths = paths.paths;
        }
      },
    },
  );
}
