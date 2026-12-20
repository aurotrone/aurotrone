import {
  assertAdmittedRunOperatorAuthority,
  type AdmittedRunOperatorAuthority,
} from "../agents/admitted-run-context.js";
import type { SessionCreatedActor } from "../config/sessions/session-entry-provenance.js";
import type { OConfig } from "../config/types.o.js";
import { isSameOIdTunnelPrincipal } from "../gateway/o-id/tunnel-principal.js";
import { resolveCreatorSandbox } from "../gateway/operator-role-policy.js";
import { decodeGatewayOperatorRecoverySource } from "../gateway/operator-run-recovery-source.codec.js";
import type { CronStoredJob } from "./types.js";

export function readCronOperatorSnapshot(job: Pick<CronStoredJob, "operatorSource">) {
  return job.operatorSource
    ? decodeGatewayOperatorRecoverySource(job.operatorSource.source).snapshot
    : undefined;
}

export function resolveCronCreatorSandbox(
  cfg: OConfig,
  params: {
    actor?: SessionCreatedActor;
    snapshot: ReturnType<typeof readCronOperatorSnapshot>;
    operatorAuthority?: AdmittedRunOperatorAuthority;
  },
): "required" | undefined {
  const { actor, snapshot, operatorAuthority } = params;
  const principal = snapshot?.oIdPrincipal;
  if (
    principal?.kind === "member" &&
    principal.authority &&
    "v" in principal.authority &&
    operatorAuthority?.originStartGrant === "operator.cron" &&
    operatorAuthority.profileId === snapshot?.profileId &&
    isSameOIdTunnelPrincipal(principal, operatorAuthority.oIdPrincipal)
  ) {
    assertAdmittedRunOperatorAuthority(operatorAuthority);
    if (operatorAuthority.rolePolicy?.sandboxRequired) {
      return "required";
    }
    return actor?.type === "human" &&
      actor.source === "profile" &&
      actor.id === operatorAuthority.profileId
      ? undefined
      : resolveCreatorSandbox(cfg, { actor });
  }
  return resolveCreatorSandbox(cfg, { actor, oIdPrincipal: principal });
}
