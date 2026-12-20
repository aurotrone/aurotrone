import type { MemorySearchManager } from "../../packages/memory-host-sdk/src/host/search-manager.types.js";
import type { OConfig } from "../config/types.o.js";

type ActiveMemorySearchPurpose = "default" | "status";

export type ActiveMemorySearchManagerResult = {
  manager: MemorySearchManager | null;
  error?: string;
};

export async function getActiveMemorySearchManager(params: {
  cfg: OConfig;
  agentId: string;
  purpose?: ActiveMemorySearchPurpose;
}): Promise<ActiveMemorySearchManagerResult> {
  const runtime = await import("./memory-host-search.runtime.js");
  return await runtime.getActiveMemorySearchManager(params);
}

export async function closeActiveMemorySearchManagers(cfg?: OConfig): Promise<void> {
  const runtime = await import("./memory-host-search.runtime.js");
  await runtime.closeActiveMemorySearchManagers(cfg);
}

export async function closeActiveMemorySearchManager(params: {
  cfg: OConfig;
  agentId: string;
}): Promise<void> {
  const runtime = await import("./memory-host-search.runtime.js");
  await runtime.closeActiveMemorySearchManager(params);
}

export type {
  MemoryReference,
  MemoryCitation,
  MemorySearchHit,
  MemoryHealth,
  MemoryStoreFieldName,
  MemoryStoreFieldRequirement,
  MemoryStoreRequest,
  MemoryStoreResult,
} from "../plugins/memory-provider-runtime-types.js";
export type {
  ActiveMemoryProviderResult,
  MemoryCallerAuthority,
  MemoryCallerContext,
} from "../plugins/memory-provider-types.js";

export async function getActiveMemoryProvider(
  params: import("../plugins/memory-provider-types.js").MemoryProviderOpenParams,
): Promise<import("../plugins/memory-provider-types.js").ActiveMemoryProviderResult> {
  const runtime = await import("./memory-host-search.runtime.js");
  return await runtime.getActiveMemoryProvider(params);
}

export async function isActiveMemoryProviderNative(params: {
  cfg: OConfig;
  agentId: string;
}): Promise<boolean> {
  const runtime = await import("./memory-host-search.runtime.js");
  return runtime.isActiveMemoryProviderNative(params);
}
