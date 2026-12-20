import { getRuntimeConfigSnapshot } from "../../config/runtime-snapshot.js";
import type { OConfig } from "../../config/types.o.js";
import { parseSecretRef } from "../../config/types.secrets.js";

function hasConfiguredSkillApiKeyRef(config?: OConfig): boolean {
  return Object.values(config?.skills?.entries ?? {}).some(
    (skillConfig) => parseSecretRef(skillConfig.apiKey) !== null,
  );
}

export function resolveSkillRuntimeConfig(config?: OConfig): OConfig | undefined {
  const runtimeConfig = getRuntimeConfigSnapshot();
  if (!runtimeConfig) {
    return config;
  }
  if (!config) {
    return runtimeConfig;
  }
  const runtimeHasRawSkillSecretRefs = hasConfiguredSkillApiKeyRef(runtimeConfig);
  const configHasRawSkillSecretRefs = hasConfiguredSkillApiKeyRef(config);
  if (runtimeHasRawSkillSecretRefs && !configHasRawSkillSecretRefs) {
    return config;
  }
  return runtimeConfig;
}
