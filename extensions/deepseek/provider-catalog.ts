import type { ProviderCatalogContext } from "o/plugin-sdk/provider-catalog-shared";
import type { ModelProviderConfig } from "o/plugin-sdk/provider-model-shared";
import { buildDeepSeekModelCatalog, DEEPSEEK_BASE_URL, DEEPSEEK_MODEL_CATALOG } from "./models.js";

export function buildDeepSeekProvider(
  defaults?: ProviderCatalogContext["manifestModelDefaults"],
): ModelProviderConfig {
  return {
    baseUrl: DEEPSEEK_BASE_URL,
    api: "openai-completions",
    models: defaults ? buildDeepSeekModelCatalog(defaults) : DEEPSEEK_MODEL_CATALOG,
  };
}
