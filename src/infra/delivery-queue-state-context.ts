import { resolveStateDir } from "../config/state-dir.js";
import { captureOStateWorkerContext } from "../state/o-state-worker-context.js";
import type { OStateWorkerContext } from "../state/o-state-worker-context.types.js";
import { isGatewayExternallySupervised } from "./gateway-supervision.js";

export type DeliveryQueueStateContext = {
  stateDir: string;
  workerContext: OStateWorkerContext;
  supervisorMode?: "external";
};

export function captureDeliveryQueueStateContext(stateDir?: string): DeliveryQueueStateContext {
  const env = resolveDeliveryQueueStateEnv(stateDir);
  return {
    workerContext: captureOStateWorkerContext({ env }),
    stateDir: resolveStateDir(env),
    ...(isGatewayExternallySupervised(process.env) ? { supervisorMode: "external" as const } : {}),
  };
}

export function resolveDeliveryQueueStateEnv(
  stateDir?: string,
  context?: DeliveryQueueStateContext,
): NodeJS.ProcessEnv {
  return context
    ? {
        ...process.env,
        AUROTRONE_STATE_DIR: context.stateDir,
        AUROTRONE_SUPERVISOR_MODE: context.supervisorMode,
      }
    : stateDir
      ? { ...process.env, AUROTRONE_STATE_DIR: stateDir }
      : process.env;
}
