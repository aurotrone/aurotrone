import { stat } from "node:fs/promises";
import { cloneEnvWithPlatformSemantics } from "../config/config-env-vars.js";
import { createSessionWorkerExecutionSource } from "../config/sessions/session-worker-execution-source.js";
import { resolveStateDir } from "../config/state-dir.js";
import { runtimeProcessEntrypoints } from "../infra/runtime-process-entrypoints.js";
import { resolveRuntimeWorkerUrl } from "../infra/runtime-worker-url.js";
import { getArtifactPreservingSqliteRead } from "../infra/sqlite-snapshot-source.js";
import {
  assertDatabaseFileIdentity,
  readDatabasePathIdentity,
} from "../infra/sqlite-worker-identity.js";
import type { SqliteWorkerStore } from "../infra/sqlite-worker-store.js";
import type { OAgentDatabaseOptions } from "../state/o-agent-db-contract.js";
import { registerOAgentDatabaseAsyncResource } from "../state/o-agent-db-resources.js";
import { captureOAgentDatabaseExecutionAsync } from "../state/o-agent-execution.js";
import {
  openOAgentSqliteWorkerStore,
  type OAgentSqliteWorkerStore,
} from "../state/o-agent-worker-store.js";
import { runOAgentWorkerWrite } from "../state/o-agent-write-admission.js";
import { resolveOStateSqlitePath } from "../state/o-state-db.paths.js";
import { captureOStateReadContext } from "../state/o-state-worker-context.js";
import {
  resolveAuthProfileDatabaseOwnerId,
  resolveAuthProfileDatabasePath,
} from "./auth-profiles/sqlite.js";
import { readPluginModelCatalogsInWorker } from "./plugin-model-catalog-read.js";
import type { PersistedPluginModelCatalog } from "./plugin-model-catalog-read.types.js";
import type { PluginModelCatalogCredentialOperations } from "./plugin-model-catalog.worker.js";

export async function withPluginModelCatalogWorker<T>(
  options: OAgentDatabaseOptions,
  prepare: boolean,
  operation: (
    scope: Pick<SqliteWorkerStore<PluginModelCatalogCredentialOperations>, "execute">,
  ) => Promise<T>,
): Promise<T> {
  const execution = await captureOAgentDatabaseExecutionAsync(options);
  let worker: OAgentSqliteWorkerStore<PluginModelCatalogCredentialOperations> | undefined;
  try {
    if (prepare) {
      await runOAgentWorkerWrite(options, () =>
        execution.prepare(
          createSessionWorkerExecutionSource(
            () => execution.assertCurrent(),
            "Catalog database preparation authority expired",
          ),
        ),
      );
    }
    worker = await openOAgentSqliteWorkerStore<PluginModelCatalogCredentialOperations>(
      options,
      { execution },
      {
        moduleUrl: resolveRuntimeWorkerUrl(runtimeProcessEntrypoints.pluginModelCatalogCredentials),
        input: undefined,
      },
    );
    return await worker.run(operation, () => execution.assertCurrent());
  } finally {
    try {
      await worker?.close();
    } finally {
      await execution.release();
    }
  }
}

export async function loadPersistedPluginModelCatalogs(
  agentDir: string,
  pluginIds?: readonly string[],
  environment: NodeJS.ProcessEnv = process.env,
): Promise<PersistedPluginModelCatalog[]> {
  if (pluginIds?.length === 0) {
    return [];
  }
  const env = cloneEnvWithPlatformSemantics(environment);
  const options = {
    agentId: resolveAuthProfileDatabaseOwnerId(agentDir),
    path: resolveAuthProfileDatabasePath(agentDir),
    env,
  };
  const root = captureOStateReadContext(resolveOStateSqlitePath(env));
  const controller = new AbortController();
  let reading: Promise<PersistedPluginModelCatalog[]> | undefined;
  const revoke = () => controller.abort(new Error("Plugin catalog read owner was revoked"));
  const close = async () => {
    revoke();
    await reading?.catch(() => undefined);
  };
  const assertCurrent = () => {
    controller.signal.throwIfAborted();
    root.admission.assertCurrent();
    root.maintenanceScope?.assertAdmission();
  };
  const unregisterAgent = registerOAgentDatabaseAsyncResource({ ...options, revoke, close });
  try {
    reading = (async () => {
      const identity = await readDatabasePathIdentity(options.path);
      assertCurrent();
      if (!identity.key.startsWith("file:")) {
        return [];
      }
      const inspection = getArtifactPreservingSqliteRead(options.path);
      const catalogs = await readPluginModelCatalogsInWorker(
        {
          ...options,
          path: inspection?.canonicalPath ?? options.path,
          expectedIdentity: inspection,
          env: { ...env, AUROTRONE_STATE_DIR: resolveStateDir(env) },
          pluginIds: pluginIds && [...pluginIds],
        },
        controller.signal,
      );
      assertDatabaseFileIdentity(await stat(options.path, { bigint: true }), identity);
      assertCurrent();
      return catalogs;
    })();
    return await reading;
  } finally {
    unregisterAgent();
  }
}
