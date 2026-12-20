import { cloneEnvWithPlatformSemantics } from "../config/config-env-vars.js";
import { resolveOStateSqlitePath } from "../state/o-state-db.paths.js";
import { captureOStateWorkerContext } from "../state/o-state-worker-context.js";
import { HostedCatalogSignedFeedMonotonicityError } from "./official-external-plugin-catalog-source.js";
import type { HostedOfficialExternalPluginCatalogSnapshotStore } from "./official-external-plugin-catalog.types.js";

type HostedOfficialExternalPluginCatalogSnapshotStoreOptions = {
  env?: NodeJS.ProcessEnv;
  stateDir?: string;
  stateDatabasePath?: string;
};

function resolveDatabaseOptions(options: HostedOfficialExternalPluginCatalogSnapshotStoreOptions) {
  const env = cloneEnvWithPlatformSemantics(options.env ?? process.env);
  if (options.stateDir) {
    env.AUROTRONE_STATE_DIR = options.stateDir;
  }
  return {
    env,
    path: options.stateDatabasePath || resolveOStateSqlitePath(env),
  };
}

export function createSqliteHostedOfficialExternalPluginCatalogSnapshotStore(
  options: HostedOfficialExternalPluginCatalogSnapshotStoreOptions = {},
): HostedOfficialExternalPluginCatalogSnapshotStore {
  return {
    async read(url) {
      const databaseOptions = resolveDatabaseOptions(options);
      const context = captureOStateWorkerContext(databaseOptions);
      const { runOStateWorkerOperation } =
        await import("../state/o-state-worker-store.js");
      return (
        (await runOStateWorkerOperation(
          context,
          (scope) => scope.execute({ type: "plugins.catalogSnapshot.read", input: { url } }),
          { existingOnly: true },
        )) ?? null
      );
    },
    async write(snapshot) {
      const now = Date.now();
      const context = captureOStateWorkerContext(resolveDatabaseOptions(options));
      const { runOStateWorkerOperation } =
        await import("../state/o-state-worker-store.js");
      const result = await runOStateWorkerOperation(context, (scope) =>
        scope.execute({
          type: "plugins.catalogSnapshot.write",
          input: { snapshot, now },
        }),
      );
      if (!result.ok) {
        throw new HostedCatalogSignedFeedMonotonicityError(result.message);
      }
    },
  };
}
