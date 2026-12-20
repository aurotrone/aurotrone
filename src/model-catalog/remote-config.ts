import type { OConfig } from "../config/types.o.js";

const DEFAULT_REMOTE_MODEL_CATALOG_URL = "https://catalog.o.ai/models/v3/catalog.json";
const RETIRED_DEFAULT_REMOTE_MODEL_CATALOG_URLS: ReadonlySet<string> = new Set([
  "https://catalog.o.ai/models/v1/catalog.json",
  "https://catalog.o.ai/models/v2/catalog.json",
]);

export function isRemoteModelCatalogRefreshEnabled(config: OConfig): boolean {
  return config.models?.catalogRefresh?.enabled !== false;
}

export function resolveRemoteCatalogUrl(config: OConfig): string {
  return config.models?.catalogRefresh?.url?.trim() || DEFAULT_REMOTE_MODEL_CATALOG_URL;
}

export function isRemoteCatalogSourceActive(config: OConfig, sourceUrl: string): boolean {
  const url = resolveRemoteCatalogUrl(config);
  return (
    sourceUrl === url ||
    (url === DEFAULT_REMOTE_MODEL_CATALOG_URL &&
      RETIRED_DEFAULT_REMOTE_MODEL_CATALOG_URLS.has(sourceUrl))
  );
}
