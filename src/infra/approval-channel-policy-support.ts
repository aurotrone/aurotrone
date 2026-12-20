import type { ChannelApprovalCapability } from "../channels/plugins/types.adapters.js";
import type { OConfig } from "../config/types.o.js";

export function canChannelEnforcePluginReviewerPolicy(
  cfg: OConfig,
  channel: string,
  capability:
    | Pick<ChannelApprovalCapability, "supportsScopedPluginApprovalApprovers">
    | null
    | undefined,
): boolean {
  return (
    !Object.hasOwn(cfg.approvals?.plugin ?? {}, channel) ||
    capability?.supportsScopedPluginApprovalApprovers === true
  );
}
