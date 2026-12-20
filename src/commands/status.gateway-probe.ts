import type { OConfig } from "../config/types.o.js";
import {
  resolveGatewayProbeAuthSafeWithSecretInputs,
  resolveGatewayProbeTarget,
} from "../gateway/probe-auth.js";

export async function resolveGatewayProbeAuthResolution(
  cfg: OConfig,
  env: NodeJS.ProcessEnv = process.env,
) {
  const target = resolveGatewayProbeTarget(cfg);
  return resolveGatewayProbeAuthSafeWithSecretInputs({
    cfg,
    mode: target.mode,
    env,
  });
}
