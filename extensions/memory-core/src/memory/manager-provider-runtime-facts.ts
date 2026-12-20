import type { MemoryEmbeddingProvider } from "o/plugin-sdk/memory-core-host-engine-embeddings";

const LOCAL_EMBEDDING_RUNTIME_FACTS = Symbol.for("o.localEmbeddingRuntimeFacts");

export function getLocalEmbeddingRuntimeFacts(provider: MemoryEmbeddingProvider | null): unknown {
  if (!provider) {
    return undefined;
  }
  const getRuntimeFacts = Reflect.get(provider, LOCAL_EMBEDDING_RUNTIME_FACTS);
  return typeof getRuntimeFacts === "function" ? getRuntimeFacts() : undefined;
}
