import { createTestEntrypoint } from "../infra/runtime-entrypoint.test-support.ts";

const entrypoint = createTestEntrypoint(import.meta.url, "state");

export const stateNativeProcessEntrypoints = {
  localOnboarding: entrypoint("local-onboarding-state.test-support"),
  agentDatabaseCrash: entrypoint("o-agent-db-crash.test-support"),
  canonicalReceipt: entrypoint("o-agent-canonical-validation-receipt.test-support"),
  agentDatabase: entrypoint("o-agent-db"),
  stateDatabase: entrypoint("o-state-db"),
  postgresStateDatabase: entrypoint("o-state-db.postgres.test-support"),
  maintenanceScope: entrypoint("o-state-db-async-lifecycle"),
  stateDatabaseCache: entrypoint("o-state-db-cache"),
  stateLease: entrypoint("o-state-lease"),
  loggingState: entrypoint("../logging/state", "logging/state.js"),
  gatewayStateOwner: entrypoint("../infra/gateway-state-owner", "infra/gateway-state-owner.js"),
  sqliteReadOnlyLocation: entrypoint(
    "../infra/sqlite-readonly-location",
    "infra/sqlite-readonly-location.js",
  ),
  nodeSqlite: entrypoint("../infra/node-sqlite", "infra/node-sqlite.js"),
} as const;
