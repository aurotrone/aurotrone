import { setRuntimeConfigSnapshot } from "../../config/runtime-snapshot.js";
import type { OConfig } from "../../config/types.o.js";

export function configWithDefaults(
  defaults: NonNullable<NonNullable<OConfig["agents"]>["defaults"]>,
): OConfig {
  const config = { agents: { defaults } };
  setRuntimeConfigSnapshot(config, config);
  return config;
}
