import { buildManifestModelProviderConfig } from "o/plugin-sdk/provider-catalog-shared";
import type { ModelProviderConfig } from "o/plugin-sdk/provider-model-shared";
import manifest from "./o.plugin.json" with { type: "json" };

export function buildTogetherProvider(): ModelProviderConfig {
  return buildManifestModelProviderConfig({
    providerId: "together",
    catalog: manifest.modelCatalog.providers.together,
  });
}
