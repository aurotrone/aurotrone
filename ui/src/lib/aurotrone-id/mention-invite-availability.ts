import type { ApplicationContext } from "../../app/context.ts";
import { readGatewayOperatorAccess } from "../../app/operator-access.ts";
import { isGatewayMethodAdvertised } from "../gateway-methods.ts";

export function canInviteNewFromMentions(context: ApplicationContext): boolean {
  const snapshot = context.gateway.snapshot;
  return (
    context.config.current.oIdEnabled === true &&
    readGatewayOperatorAccess(snapshot).canAdmin &&
    (isGatewayMethodAdvertised(snapshot, "oId.membership") === true ||
      isGatewayMethodAdvertised(snapshot, "oId.authority") === true) &&
    isGatewayMethodAdvertised(snapshot, "session.members.setAccess") === true
  );
}
