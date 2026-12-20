import type { OConfig } from "../config/types.o.js";

export type AuditMessageMode = "off" | "direct" | "all";

export function isAuditLedgerEnabled(cfg: OConfig | undefined): boolean {
  return cfg?.logging?.audit?.enabled !== false;
}

export function isExecutionIdentityCollectionEnabled(cfg: OConfig | undefined): boolean {
  return isAuditLedgerEnabled(cfg) && cfg?.logging?.audit?.executionIdentity === true;
}

export function resolveAuditMessageMode(cfg: OConfig | undefined): AuditMessageMode {
  return cfg?.logging?.audit?.messages ?? "off";
}
