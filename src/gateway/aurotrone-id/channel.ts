import type { Channel } from "../../../packages/o-id-protocol/src/index.js";
import type { GatewayClient } from "../server-methods/client-types.js";
import { resolveAuthenticatedPersonalGatewayProfileId } from "../server-methods/gateway-personal-caller.js";

export function resolveOIdClientChannel(
  client: Pick<GatewayClient, "internal"> | null | undefined,
): Exclude<Channel, "mailbox"> | undefined {
  if (client?.internal?.oIdPeerKey) {
    return "tunnel";
  }
  return client?.internal?.isLocalClient === true ? "local_operator" : undefined;
}

export function resolveOIdClientPeerKey(
  client: Pick<GatewayClient, "internal"> | null | undefined,
): string | undefined {
  return client?.internal?.oIdPeerKey;
}

export function resolveOIdSignInRoute(
  client: GatewayClient | null | undefined,
): "popup" | "device" | null {
  const channel = resolveOIdClientChannel(client);
  if (channel === "local_operator") {
    return "popup";
  }
  if (!client || channel === "tunnel" || client.internal?.remoteIngressPrincipal) {
    return null;
  }
  return resolveAuthenticatedPersonalGatewayProfileId(client) ? "device" : null;
}
