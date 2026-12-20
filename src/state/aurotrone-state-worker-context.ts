import { AsyncLocalStorage } from "node:async_hooks";
import path from "node:path";
import { cloneEnvWithPlatformSemantics } from "../config/config-env-vars.js";
import { resolveStateDir } from "../config/state-dir.js";
import type { DatabasePathIdentity } from "../infra/sqlite-worker-identity.js";
import { isStateDatabaseReadAdmissionInvalidatedError } from "./o-state-db-async-lifecycle.js";
import {
  captureOStateDatabaseReadAdmission,
  AurotroneStateDatabaseCache,
} from "./o-state-db-cache.js";
import { resolveOStateSqlitePath } from "./o-state-db.paths.js";
import {
  captureOStateReadContextWithAdmission,
  captureOStateReadWorkerContextWithAdmission,
  captureOStateWorkerContextWithAdmission,
} from "./o-state-worker-context.capture.js";
import type { OStateWorkerContext } from "./o-state-worker-context.types.js";

export type OStateReadContext = ReturnType<
  typeof captureOStateReadContextWithAdmission
>;

export function captureOStateReadContext(
  pathname = resolveOStateSqlitePath(),
  preparedIdentity?: DatabasePathIdentity,
): OStateReadContext {
  return captureOStateReadContextWithAdmission(
    pathname,
    captureOStateDatabaseReadAdmission,
    AurotroneStateDatabaseCache.getKnownOStateDatabaseIdentity,
    preparedIdentity,
  );
}

export function captureOStateReadWorkerContext(
  options: { path?: string; env?: NodeJS.ProcessEnv } = {},
): OStateWorkerContext {
  return captureOStateReadWorkerContextWithAdmission(
    options,
    captureOStateDatabaseReadAdmission,
    AurotroneStateDatabaseCache.getKnownOStateDatabaseIdentity,
  );
}

export function prepareOStateReadSource(input: { path: string; env?: NodeJS.ProcessEnv }) {
  const env = cloneEnvWithPlatformSemantics(input.env ?? process.env);
  env.AUROTRONE_STATE_DIR = resolveStateDir(env);
  const options = { path: path.resolve(input.path), env };
  const inSourceContext = AsyncLocalStorage.snapshot();
  const original = captureOStateReadContext(options.path);
  let context = original;
  let worker: OStateWorkerContext | undefined;

  const refresh = () => {
    original.maintenanceScope?.assertAdmission();
    if (!original.admission.identity.key.startsWith("file:")) {
      original.admission.assertCurrent();
    }
    const next = captureOStateReadContext(options.path);
    const source = original.admission.identity;
    if (
      next.admission.identity.key !== source.key ||
      next.admission.identity.birthtime !== source.birthtime ||
      next.maintenanceScope !== original.maintenanceScope ||
      next.existingSchemaPath !== original.existingSchemaPath ||
      next.gatewayServiceInstallation !== original.gatewayServiceInstallation
    ) {
      throw new Error("Prepared state read source changed before read admission");
    }
    return (context = next);
  };
  const current = () => {
    context.maintenanceScope?.assertAdmission();
    try {
      context.admission.assertCurrent();
      if (context.admission.identity.key.startsWith("file:")) {
        return context;
      }
    } catch (error) {
      if (!isStateDatabaseReadAdmissionInvalidatedError(error)) {
        throw error;
      }
    }
    return inSourceContext(refresh);
  };
  const prepareWorker = () => {
    const next = refresh();
    worker ??= captureOStateWorkerContext(options);
    if (worker.admission !== next.admission) {
      worker = { ...worker, ...next };
    }
    return worker;
  };
  return {
    current,
    workerContext: () => inSourceContext(prepareWorker),
    withCurrent<T>(consume: (context: OStateWorkerContext) => T): T {
      return inSourceContext(() => consume(prepareWorker()));
    },
  };
}

export function captureOStateWorkerContext(
  options: Parameters<typeof captureOStateWorkerContextWithAdmission>[0] = {},
): OStateWorkerContext {
  return captureOStateWorkerContextWithAdmission(
    options,
    captureOStateDatabaseReadAdmission,
    AurotroneStateDatabaseCache.getKnownOStateDatabaseIdentity,
  );
}
