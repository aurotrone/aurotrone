import { buildManifestModelProviderConfig } from "o/plugin-sdk/provider-catalog-shared";
import type { ModelProviderConfig } from "o/plugin-sdk/provider-model-shared";
import manifest from "./o.plugin.json" with { type: "json" };

export function buildLongCatProvider(): ModelProviderConfig {
  return buildManifestModelProviderConfig({
    providerId: "longcat",
    catalog: manifest.modelCatalog.providers.longcat,
  });
}
