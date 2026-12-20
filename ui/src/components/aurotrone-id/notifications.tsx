import { onSettled } from "solid-js";
import { startOIdFeatureLifetime } from "../../lib/o-id/feature-lifetime.ts";
import { bindOwnerApprovalNotifications } from "../../lib/o-id/owner-approval-notifications.ts";
import { useApplication } from "../../lib/reactive/context.ts";
import { bindJoinRequestPrompt } from "./join-request-prompt.tsx";
import { bindOwnerAlertLink } from "./owner-alert-link.ts";

export function OIdNotifications() {
  const context = useApplication();
  onSettled(() => {
    const end = startOIdFeatureLifetime();
    const unbind = bindOwnerApprovalNotifications(context.gateway);
    const unbindJoinRequests = bindJoinRequestPrompt(context);
    const unbindAlertLink = bindOwnerAlertLink(context);
    return () => {
      unbindAlertLink();
      unbindJoinRequests();
      unbind();
      end();
    };
  });
  return null;
}
