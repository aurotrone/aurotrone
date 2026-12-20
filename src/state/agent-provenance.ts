import { createSqliteWorkerWriteAdmission } from "../infra/sqlite-worker-store.js";
import { normalizeAgentId } from "../routing/session-key.js";
import { withAgentProvenancePublication } from "./agent-provenance-publication.js";
import type { AgentCreatedVia, AgentProvenance } from "./agent-provenance.types.js";
import { executeExistingOStateRead } from "./o-state-db-readonly.js";
import type { OStateDatabaseOptions } from "./o-state-db.js";
import { captureOStateWorkerContext } from "./o-state-worker-context.js";

export type { AgentCreatedVia, AgentProvenance } from "./agent-provenance.types.js";

type AgentProvenanceOptions = OStateDatabaseOptions & { nowMs?: number };

export async function recordAgentProvenance(
  agentId: string,
  provenance: { createdVia: AgentCreatedVia; creatorAgentId?: string },
  options: AgentProvenanceOptions = {},
): Promise<void> {
  const context = captureOStateWorkerContext({
    ...options,
    path: options.database?.path ?? options.path,
  });
  const input = {
    agentId: normalizeAgentId(agentId),
    createdVia: provenance.createdVia,
    creatorAgentId: provenance.creatorAgentId ? normalizeAgentId(provenance.creatorAgentId) : null,
    createdAtMs: options.nowMs ?? Date.now(),
  };
  const { runOStateWorkerOperation } = await import("./o-state-worker-store.js");
  await runOStateWorkerOperation(
    context,
    (scope) => scope.execute({ type: "agentProvenance.record", input }),
    {
      createAdmission: withAgentProvenancePublication(
        createSqliteWorkerWriteAdmission(context.admission.assertCurrent, [
          context.admission.databasePath,
        ]),
        context,
      ),
    },
  );
}

type AgentProvenanceReadOptions = Pick<OStateDatabaseOptions, "env" | "path">;
const DISPLAY_PROVENANCE_BATCH_SIZE = 256;

export async function readAgentProvenanceForDisplay(
  agentIds: readonly string[],
  options: AgentProvenanceReadOptions = {},
): Promise<AgentProvenance[]> {
  if (agentIds.length === 0) {
    return [];
  }
  const context = captureOStateWorkerContext(options);
  const requestedIds = agentIds.map(normalizeAgentId);
  const records: AgentProvenance[] = [];
  for (let offset = 0; offset < requestedIds.length; offset += DISPLAY_PROVENANCE_BATCH_SIZE) {
    const batch = await executeExistingOStateRead(
      { path: context.admission.databasePath, env: context.environment },
      {
        type: "agentProvenance.readBatch",
        input: { agentIds: requestedIds.slice(offset, offset + DISPLAY_PROVENANCE_BATCH_SIZE) },
      },
      { context, current: true },
    );
    context.admission.assertCurrent();
    records.push(...(batch?.records ?? []));
  }
  return records;
}

export async function listAgentProvenance(
  options: AgentProvenanceReadOptions = {},
): Promise<AgentProvenance[]> {
  const context = captureOStateWorkerContext(options);
  const reply = await executeExistingOStateRead(
    { path: context.admission.databasePath, env: context.environment },
    { type: "agentProvenance.list", input: undefined },
    { context, current: true },
  );
  context.admission.assertCurrent();
  return reply?.records ?? [];
}
