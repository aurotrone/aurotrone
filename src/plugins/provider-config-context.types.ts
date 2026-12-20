import type { ModelProviderConfig } from "../config/types.js";
import type { OConfig } from "../config/types.o.js";

export type ProviderNormalizeConfigContext = {
  provider: string;
  providerConfig: ModelProviderConfig;
};

export type ProviderResolveConfigApiKeyContext = {
  provider: string;
  env: NodeJS.ProcessEnv;
};

export type ProviderApplyConfigDefaultsContext = {
  provider: string;
  config: OConfig;
  env: NodeJS.ProcessEnv;
};
