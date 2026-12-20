import type { OConfig } from "../config/types.o.js";

export function enableDefaultOnboardingInternalHooks(cfg: OConfig): OConfig {
  const existingInternal = cfg.hooks?.internal;
  const entry = existingInternal?.entries?.["session-memory"];
  if (existingInternal?.enabled === false || entry?.enabled === false || entry?.enabled === true) {
    return cfg;
  }

  return {
    ...cfg,
    hooks: {
      ...cfg.hooks,
      internal: {
        ...existingInternal,
        entries: {
          ...existingInternal?.entries,
          "session-memory": { ...entry, enabled: true },
        },
      },
    },
  };
}
