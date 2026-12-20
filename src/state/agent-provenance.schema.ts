import { createOStateSchemaEnsurer } from "./o-state-feature-schema-ensure.js";

export const ensureAgentProvenanceSchema = createOStateSchemaEnsurer({
  table: "agent_provenance",
  operationLabel: "agent-provenance.schema.ensure",
});
