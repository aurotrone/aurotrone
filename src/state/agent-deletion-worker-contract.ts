import type { PersistedTemplateInstall } from "../templates/provenance-types.js";
import type { OStateLeaseIdentity } from "./o-state-lease.types.js";

export type AgentDeletionWorkerPredicate = {
  agentId: string;
  operationId: string;
  expectedTemplateInstall?: PersistedTemplateInstall | null;
};

export type AgentDeletionWorkerGuard = {
  lease: OStateLeaseIdentity;
  predicate: AgentDeletionWorkerPredicate;
};
