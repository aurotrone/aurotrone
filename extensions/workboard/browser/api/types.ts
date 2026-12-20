import type { SessionRow } from "@o/gateway-protocol";

export type { AgentsListResult } from "@o/gateway-protocol";
export type GatewaySessionRow = SessionRow & {
  hasActiveRun?: boolean;
  abortedLastRun?: boolean;
};
