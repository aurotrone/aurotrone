import {
  execPolicy,
  type EmbeddedRunAttemptParamsV2,
} from "o/plugin-sdk/agent-harness-runtime";
import { resolveAgentConfig } from "o/plugin-sdk/agent-scope-runtime";
import type { OConfig } from "o/plugin-sdk/config-contracts";
import {
  resolveExecApprovalsFromFile,
  type ExecApprovalsFile,
} from "o/plugin-sdk/exec-approvals-runtime";
import type {
  OExecApprovalFloorsForCodexAppServer,
  OExecMode,
  OExecPolicyForCodexAppServer,
} from "./config-contracts.js";
import { readExecAsk, readExecSecurity, readRecord } from "./config-utils.js";

export function resolveOExecPolicyForCodexAppServer(params: {
  permissionMode?: EmbeddedRunAttemptParamsV2["permissionMode"];
  execOverrides?: {
    mode?: unknown;
    security?: unknown;
    ask?: unknown;
  };
  approvals?: ExecApprovalsFile;
  config?: OConfig;
  agentId?: string;
}): OExecPolicyForCodexAppServer {
  if (params.permissionMode === "full") {
    return resolveOExecPolicy({ mode: "full" });
  }
  const globalExec = readRecord(params.config?.tools?.exec);
  const globalPolicy = applyOExecPolicyLayer(
    resolveOExecPolicy({ mode: "full" }, false),
    globalExec,
  );
  const agentId = params.agentId?.trim();
  const agentExec = agentId
    ? readRecord(resolveAgentConfig(params.config ?? {}, agentId)?.tools?.exec)
    : undefined;
  const basePolicy = applyOExecPolicyLayer(globalPolicy, agentExec);
  const overridePolicy = applyOExecPolicyLayer(basePolicy, params.execOverrides);
  const approvalFloors = params.approvals
    ? resolveExecApprovalsFromFile({
        file: params.approvals,
        agentId: params.agentId,
        overrides: { security: overridePolicy.security, ask: overridePolicy.ask },
      }).agent
    : undefined;
  if (!approvalFloors) {
    return overridePolicy;
  }
  const nextSecurity = approvalFloors.security
    ? execPolicy.minSecurity(overridePolicy.security, approvalFloors.security)
    : overridePolicy.security;
  const nextAsk = approvalFloors.ask
    ? execPolicy.maxAsk(overridePolicy.ask, approvalFloors.ask)
    : overridePolicy.ask;
  if (nextSecurity === overridePolicy.security && nextAsk === overridePolicy.ask) {
    return overridePolicy;
  }
  return resolveOExecPolicy({ security: nextSecurity, ask: nextAsk });
}

function applyOExecPolicyLayer(
  base: OExecPolicyForCodexAppServer,
  exec?: { mode?: unknown; security?: unknown; ask?: unknown },
): OExecPolicyForCodexAppServer {
  if (!exec) {
    return base;
  }
  const mode = readExecMode(exec.mode);
  if (mode !== undefined) {
    return resolveOExecPolicy({ mode });
  }
  const security = readExecSecurity(exec.security);
  const ask = readExecAsk(exec.ask);
  if (security === undefined && ask === undefined) {
    return base;
  }
  return resolveOExecPolicy({ security: security ?? base.security, ask: ask ?? base.ask });
}

function resolveOExecPolicy(
  policy: OExecApprovalFloorsForCodexAppServer & { mode?: OExecMode },
  touched = true,
): OExecPolicyForCodexAppServer {
  const { mode, security, ask } = execPolicy.resolveExecModePolicy({
    mode: policy.mode,
    security: policy.security ?? "full",
    ask: policy.ask ?? "off",
  });
  return { mode, security, ask, touched };
}

function readExecMode(value: unknown): OExecMode | undefined {
  return value === "deny" ||
    value === "allowlist" ||
    value === "ask" ||
    value === "auto" ||
    value === "full"
    ? value
    : undefined;
}
