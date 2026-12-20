import { resolveMergedModelProviderConfig } from "o/plugin-sdk/provider-catalog-shared";
import {
  applyProviderConfigWithModelCatalogPreset,
  type ModelDefinitionConfig,
  type OConfig,
} from "o/plugin-sdk/provider-onboard";
import { BIFROST_BASE_URL, normalizeBifrostBaseUrl } from "./defaults.js";

export function buildBifrostConnectionConfig(
  config: OConfig,
  baseUrl: string,
  anonymous: boolean,
): OConfig {
  const existing = resolveMergedModelProviderConfig(config, "bifrost");
  const sameEndpoint = existing && normalizeBifrostBaseUrl(existing.baseUrl) === baseUrl;
  return {
    ...config,
    models: {
      ...config.models,
      providers: {
        ...config.models?.providers,
        bifrost: {
          ...existing,
          baseUrl,
          api: "openai-completions",
          models: existing?.models ?? [],
          auth: anonymous ? "none" : undefined,
          apiKey: undefined,
          authHeader: undefined,
          headers: undefined,
          request: sameEndpoint
            ? { ...existing.request, auth: undefined, headers: undefined }
            : undefined,
        },
      },
    },
  };
}

export function applyBifrostModelConfig(config: OConfig, model: ModelDefinitionConfig) {
  return applyProviderConfigWithModelCatalogPreset(config, {
    providerId: "bifrost",
    baseUrl: config.models?.providers?.bifrost?.baseUrl ?? BIFROST_BASE_URL,
    api: "openai-completions",
    catalogModels: [model],
    aliases: [{ modelRef: `bifrost/${model.id}`, alias: "Bifrost" }],
  });
}
