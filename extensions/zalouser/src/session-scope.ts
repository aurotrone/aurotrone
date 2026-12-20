import type { OConfig } from "o/plugin-sdk/config-contracts";

export function resolveZalouserDmSessionScope(config: OConfig) {
  const configured = config.session?.dmScope;
  return configured === "main" || !configured ? "per-channel-peer" : configured;
}
