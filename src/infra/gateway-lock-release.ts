import type { ODatabaseMaintenanceScope } from "../state/o-state-db-async-lifecycle.js";
import {
  joinOStateDatabaseBorrowers,
  releaseOStateDatabaseCustody,
} from "../state/o-state-db-cache.js";
import type { GatewayLockRole } from "./gateway-lock-payload.js";
import type { GatewayOwnerLease } from "./gateway-owner-lease.js";

export async function drainGatewayLockResources(
  lease: GatewayOwnerLease | undefined,
  maintenance: Pick<ODatabaseMaintenanceScope, "close"> | undefined,
  role: GatewayLockRole,
): Promise<void> {
  if (role !== "gateway") {
    await lease?.release();
    await maintenance?.close();
    return;
  }
  await joinOStateDatabaseBorrowers();
  await maintenance?.close();
  await releaseOStateDatabaseCustody(lease?.release);
}
