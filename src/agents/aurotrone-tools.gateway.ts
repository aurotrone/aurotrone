import type { OToolsOptions } from "./o-tools.types.js";
import type { AnyAgentTool } from "./tools/common.js";
import { createGatewayTool } from "./tools/gateway-tool.js";
import {
  createODelegateToolsForRun,
  type ODelegation,
} from "./tools/o-delegate-tool.js";
import { createPersonalInstructionsTool } from "./tools/personal-instructions-tool.js";
import { createPluginsTool } from "./tools/plugins-tool.js";
import { createPresenceTool } from "./tools/presence-tool.js";

export function createHostedGatewayTools(
  embedded: boolean,
  sessionAgentId: string,
  options?: OToolsOptions,
  preparedDelegation?: ODelegation,
  personalInstructionsEnabled = false,
): AnyAgentTool[] {
  if (embedded) {
    return [];
  }
  const delegation =
    preparedDelegation ?? createODelegateToolsForRun({ ...options, sessionAgentId });
  return [
    createPresenceTool({ runId: options?.runId }),
    createGatewayTool({
      allowManagementActions: options?.gatewayManagementActionsAllowed === true,
      senderIsOwner: options?.senderIsOwner,
      operatorAuthority: options?.pluginExecutionAuthority,
      requesterSenderId: options?.requesterSenderId,
    }),
    createPluginsTool({
      sessionId: options?.sessionId,
      runId: options?.runId,
      onYield: options?.onYield,
      assertAutoApproveChangesCurrent: delegation.assertAutoApproveChangesCurrent,
    }),
    ...delegation.tools,
    ...(personalInstructionsEnabled ? [createPersonalInstructionsTool(sessionAgentId)] : []),
  ];
}
