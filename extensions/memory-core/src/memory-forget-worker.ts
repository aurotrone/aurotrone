import { createLazyRuntimeModule } from "o/plugin-sdk/lazy-runtime";
import { resolveRuntimeWorkerUrl } from "o/plugin-sdk/process-runtime";
import {
  openOAgentSqliteWorkerStoreV2,
  resolveOAgentSqlitePath,
  type OAgentDatabaseExecution,
  type SqliteWorkerStore,
} from "o/plugin-sdk/sqlite-runtime";
import type {
  MemoryEntryOriginBinding,
  MemoryEntryOriginOperations,
} from "./memory-entry-origins-task.js";
import { withMemoryIndexGeneration } from "./memory/manager-index-generation-lease.js";

const loadEntrypoints = createLazyRuntimeModule(
  () => import("./memory/manager-cpu-entrypoints.js"),
);

export async function withMemoryForgetWorker<T>(
  options: Parameters<typeof openOAgentSqliteWorkerStoreV2>[0],
  execution: OAgentDatabaseExecution,
  input: Extract<MemoryEntryOriginBinding, { kind: "forget" }>,
  operation: (scope: Pick<SqliteWorkerStore<MemoryEntryOriginOperations>, "execute">) => Promise<T>,
): Promise<T> {
  const { memoryCpuProcessEntrypoints } = await loadEntrypoints();
  const assertCurrent = () => execution.assertCurrent();
  const worker = await openOAgentSqliteWorkerStoreV2<MemoryEntryOriginOperations>(
    options,
    { version: 2, assertCurrent },
    {
      moduleUrl: resolveRuntimeWorkerUrl(memoryCpuProcessEntrypoints.entryOrigins),
      input,
    },
  );
  try {
    await worker.prepare();
    return await withMemoryIndexGeneration(
      resolveOAgentSqlitePath(options),
      "mutation",
      () => worker.run(operation, assertCurrent),
    );
  } finally {
    await worker.close();
  }
}
