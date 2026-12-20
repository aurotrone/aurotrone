import type { OConfig } from "o/plugin-sdk/config-contracts";

type LegacyConfigRule = {
  path: string[];
  message: string;
  match: (value: unknown) => boolean;
};

export const legacyConfigRules: LegacyConfigRule[] = [];

export function normalizeCompatibilityConfig({ cfg }: { cfg: OConfig }): {
  config: OConfig;
  changes: string[];
} {
  return { config: cfg, changes: [] };
}
