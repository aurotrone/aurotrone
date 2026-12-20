import type { OConfig } from "../../config/types.o.js";

export function fixedStoreOwnershipConfig(storePath: string, owned = true): OConfig {
  return {
    session: { scope: "global", store: storePath },
    agents: {
      ownership: "explicit",
      ...(owned ? { defaults: { sessionStore: { agentId: "ops" } } } : {}),
      entries: { ops: {}, research: {} },
    },
  };
}
