import type { ModelDecisionCapabilities } from "@o/model-catalog-core/model-catalog-types";

export type PreparedDecisionBillingFacts = {
  provider: string;
  model: string;
  billing?: ModelDecisionCapabilities["billing"];
};
