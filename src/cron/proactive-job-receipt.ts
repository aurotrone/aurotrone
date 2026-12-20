import { normalizeAgentId } from "../routing/session-key.js";
import { executeExistingOStateRead } from "../state/o-state-db-readonly.js";
import type { OStateDatabaseOptions } from "../state/o-state-db.js";
import type { OStateReadOptions } from "../state/o-state-read.types.js";
import { captureOStateReadWorkerContext } from "../state/o-state-worker-context.js";
import type { DefaultProactiveJobReceipt } from "./proactive-job-receipt.types.js";
import { resolveCronStoreKeyAsync } from "./store/paths.js";
import type { CronStoredJob } from "./types.js";

export {
  readDefaultProactiveJobReceiptInDatabase,
  recordDefaultProactiveJobInDatabase,
  recordConvertedProactiveJobInDatabase,
} from "./proactive-job-receipt.kernel.js";
export type { DefaultProactiveJobReceipt } from "./proactive-job-receipt.types.js";

export async function readDefaultProactiveJobReceiptsAsync(
  storePath: string | undefined,
  agentIds: readonly string[],
  options: Pick<OStateDatabaseOptions, "path" | "env"> = {},
  readOptions: Pick<OStateReadOptions, "context" | "current" | "signal"> = {},
): Promise<Record<string, DefaultProactiveJobReceipt>> {
  if (agentIds.length === 0) {
    return {};
  }
  const context = readOptions.context ?? captureOStateReadWorkerContext(options);
  const ids = [...new Set(agentIds.map(normalizeAgentId))];
  const storeKey = await resolveCronStoreKeyAsync(storePath, options.env, context);
  return readDefaultProactiveJobReceiptsByKeyAsync(storeKey, ids, options, readOptions);
}

export async function readDefaultProactiveJobReceiptsByKeyAsync(
  storeKey: string,
  agentIds: readonly string[],
  options: Pick<OStateDatabaseOptions, "path" | "env"> = {},
  readOptions: Pick<OStateReadOptions, "context" | "current" | "signal"> = {},
): Promise<Record<string, DefaultProactiveJobReceipt>> {
  if (agentIds.length === 0) {
    return {};
  }
  const reply = await executeExistingOStateRead(
    options,
    {
      type: "automationProactive.receipts",
      input: {
        storeKey,
        agentIds: [...new Set(agentIds.map(normalizeAgentId))],
      },
    },
    readOptions,
  );
  if (!reply) {
    return {};
  }
  if (!reply.ok || reply.type !== "automationProactive.receipts") {
    throw new Error("Default automation receipt read did not return its admitted snapshot");
  }
  return reply.receipts;
}

export async function readDefaultProactiveJobsAsync(
  storePath: string | undefined,
  agentIds: readonly string[],
  options: Pick<OStateDatabaseOptions, "path" | "env"> = {},
): Promise<CronStoredJob[]> {
  if (agentIds.length === 0) {
    return [];
  }
  const context = captureOStateReadWorkerContext(options);
  const storeKey = await resolveCronStoreKeyAsync(storePath, options.env, context);
  return readDefaultProactiveJobsByKeyAsync(storeKey, agentIds, options);
}

export async function readDefaultProactiveJobsByKeyAsync(
  storeKey: string,
  agentIds: readonly string[],
  options: Pick<OStateDatabaseOptions, "path" | "env"> = {},
): Promise<CronStoredJob[]> {
  if (agentIds.length === 0) {
    return [];
  }
  const reply = await executeExistingOStateRead(options, {
    type: "automationProactive.jobs",
    input: {
      storeKey,
      agentIds: [...new Set(agentIds.map(normalizeAgentId))],
    },
  });
  if (!reply) {
    return [];
  }
  if (!reply.ok || reply.type !== "automationProactive.jobs") {
    throw new Error("Default automation job read did not return its admitted snapshot");
  }
  return reply.jobs;
}
