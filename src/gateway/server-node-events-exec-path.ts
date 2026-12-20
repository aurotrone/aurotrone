import { withNodePathPrependWarning } from "../agents/exec-node-path-prepend.js";
import { resolveExecToolConfig } from "../agents/lazy-exec-tool.js";
import type { OConfig } from "../config/types.o.js";
import { normalizePathPrepend } from "../infra/path-prepend.js";

export function withNodeExecPathPrependWarning(text: string, cfg: OConfig, agentId: string) {
  const configured = resolveExecToolConfig({ cfg, agentId }).configuredPathPrepend;
  return withNodePathPrependWarning(text, normalizePathPrepend(configured).length > 0);
}
