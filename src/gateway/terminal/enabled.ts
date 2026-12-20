import type { OConfig } from "../../config/types.o.js";

export function isTerminalConfigEnabled(config: OConfig | undefined): boolean {
  return config?.gateway?.terminal?.enabled !== false;
}
