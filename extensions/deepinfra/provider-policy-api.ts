import type { ModelProviderConfig } from "o/plugin-sdk/provider-model-types";

export { resolveModelProfileClasses } from "./model-profile-policy.js";

export function normalizeConfig(params: {
  provider: string;
  providerConfig: ModelProviderConfig;
}): ModelProviderConfig {
  return params.providerConfig;
}
