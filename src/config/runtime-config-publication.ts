import type { OConfig } from "./types.o.js";

export const runtimeConfigPublication: {
  current?: { config: OConfig; revision: object };
} = {};
