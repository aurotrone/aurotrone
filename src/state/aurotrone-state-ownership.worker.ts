import { routeLogsToStderr } from "../logging/console.js";
import type { OStateOwnershipWorkerReply } from "./o-state-ownership-worker.js";
import {
  inspectOStateOwnershipInProcess,
  type OExternalStateOwnership,
} from "./o-state-ownership.js";
import { encodeOStateWorkerError } from "./o-state-worker-error.js";

function inspect(databasePath: string | undefined): OStateOwnershipWorkerReply {
  try {
    if (!databasePath) {
      throw new Error("Shared-state ownership worker requires a database path");
    }
    const ownership: OExternalStateOwnership | null =
      inspectOStateOwnershipInProcess(databasePath);
    return { ok: true, ownershipJson: JSON.stringify(ownership) };
  } catch (error) {
    const workerError = encodeOStateWorkerError(error, { includeOrdinary: true });
    if (!workerError) {
      throw error;
    }
    return { ok: false, workerError };
  }
}

routeLogsToStderr();
process.stdout.write(JSON.stringify(inspect(process.argv[2])));
