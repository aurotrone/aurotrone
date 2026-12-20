import type { OConfig } from "../config/types.o.js";
import { getEmbeddingProvider, listEmbeddingProviders } from "./embedding-provider-runtime.js";
import { listRegisteredEmbeddingProviders } from "./embedding-providers.js";
import type { MemoryEmbeddingProviderAdapter } from "./registry-contribution-types.js";

export function listRegisteredMemoryEmbeddingProviderAdapters(): MemoryEmbeddingProviderAdapter[] {
  return listRegisteredEmbeddingProviders().map((entry) => entry.adapter);
}

export function listMemoryEmbeddingProviders(
  cfg?: OConfig,
): MemoryEmbeddingProviderAdapter[] {
  return listEmbeddingProviders(cfg);
}

export function getMemoryEmbeddingProvider(
  id: string,
  cfg?: OConfig,
): MemoryEmbeddingProviderAdapter | undefined {
  return getEmbeddingProvider(id, cfg);
}
