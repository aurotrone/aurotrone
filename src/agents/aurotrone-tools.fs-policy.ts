import type { OToolsOptions } from "./o-tools.types.js";
import { resolveEffectiveSessionReadOnly } from "./session-permission-exec-mode.js";
import { subagentAttachmentRootForRun } from "./subagents/subagent-attachment-paths.js";
import { resolveOToolsFsPolicy, type ToolFsPolicy } from "./tool-fs-policy.js";

export function resolveCapturedOToolsFsPolicy(
  options: Pick<
    OToolsOptions,
    | "fsPolicy"
    | "config"
    | "sessionPermissionPolicy"
    | "pluginExecutionAuthority"
    | "runSessionKey"
    | "agentSessionKey"
  >,
  sessionAgentId: string,
): ToolFsPolicy | undefined {
  const participationCeiling = options.pluginExecutionAuthority?.participationCeiling;
  const policy =
    options.fsPolicy ??
    resolveOToolsFsPolicy({
      cfg: options.config,
      agentId: sessionAgentId,
      sessionPermissionPolicy: options.sessionPermissionPolicy,
      participationCeiling,
      attachmentReadRoot: subagentAttachmentRootForRun(
        sessionAgentId,
        options.runSessionKey ?? options.agentSessionKey,
      ),
    });
  return policy &&
    resolveEffectiveSessionReadOnly({
      sessionPermissionPolicy: options.sessionPermissionPolicy,
      participationCeiling,
    })
    ? { ...policy, readOnly: true }
    : policy;
}
