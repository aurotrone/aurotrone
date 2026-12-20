import { AsyncLocalStorage } from "node:async_hooks";
import type { OStateLeaseContext } from "./o-state-lease-context.js";

export const agentDatabaseMaintenanceAuthority = new AsyncLocalStorage<{
  authority: OStateLeaseContext;
  databasePath: string;
  assertScopeCurrent?: () => void;
}>();

export class AgentDatabaseMaintenanceRequiredError extends Error {
  override name = "AgentDatabaseMaintenanceRequiredError";
}

export function assertAgentDatabaseMaintenanceAuthority(
  expected?: OStateLeaseContext,
): void {
  const authority = agentDatabaseMaintenanceAuthority.getStore()?.authority;
  if (!authority || (expected && authority !== expected)) {
    const ErrorType = authority ? Error : AgentDatabaseMaintenanceRequiredError;
    throw new ErrorType(
      "Agent database migration requires stopped-writer maintenance; stop active agents and run aurotrone doctor --fix.",
    );
  }
  authority.assertOwned();
  agentDatabaseMaintenanceAuthority.getStore()?.assertScopeCurrent?.();
}
