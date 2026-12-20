import { isDeepStrictEqual } from "node:util";
import { ErrorCodes, errorShape } from "../../../packages/gateway-protocol/src/index.js";
import type { DeviceMailRequest } from "../../../packages/o-id-protocol/src/index.js";
import {
  resolveOIdClientChannel,
  resolveOIdClientPeerKey,
} from "../o-id/channel.js";
import { relayDeviceMail } from "../o-id/device-mail-relay.js";
import type { OIdService } from "../o-id/service.js";
import type { GatewayRequestHandlerOptions } from "./types.js";

export async function handleOIdDeviceMail(
  opts: GatewayRequestHandlerOptions,
  service: OIdService,
) {
  const deny = () =>
    opts.respond(
      false,
      undefined,
      errorShape(ErrorCodes.INVALID_REQUEST, "Only an active owner device can use device mail"),
    );
  const owner = await service.prepareOwnerClientCheck(
    resolveOIdClientChannel(opts.client),
    resolveOIdClientPeerKey(opts.client),
  );
  if (!owner()) {
    deny();
    return;
  }
  const request = opts.params;
  const link = await service.linkStatus();
  if (!owner() || !link.linked || !link.auroId) {
    deny();
    return;
  }
  if (request.operation === "context") {
    const binding = await service.ownerBinding();
    if (!owner()) {
      deny();
      return;
    }
    opts.respond(true, { link, binding });
    return;
  }
  const baseUrl = opts.context.getRuntimeConfig().gateway?.oId?.discoveryUrl;
  if (!baseUrl) {
    deny();
    return;
  }
  const stillAuthorized = async () => {
    if (!owner()) {
      return false;
    }
    const live = await service.linkStatus();
    return Boolean(
      owner() &&
      live.auroId === link.auroId &&
      live.ownerDevices?.some((device) => isDeepStrictEqual(device.cert, request.certificate)),
    );
  };
  try {
    const result = await relayDeviceMail({
      baseUrl,
      auroId: link.auroId,
      // SAFETY: relayDeviceMail validates the operation and every field before relaying.
      request: opts.params as DeviceMailRequest,
      activeCertificates: (link.ownerDevices ?? []).map((device) => device.cert),
      stillAuthorized,
      signal: opts.client?.connectionSignal,
    });
    if (!(await stillAuthorized()) || opts.client?.connectionSignal?.aborted) {
      deny();
      return;
    }
    opts.respond(true, result);
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined;
    const code = cause instanceof Error && "code" in cause ? cause.code : undefined;
    opts.context.logGateway.warn(
      `o-id: device mail ${String(request.operation)} failed: ${
        error instanceof Error ? `${error.name}: ${error.message}` : "unknown error"
      }${typeof code === "string" ? ` (${code})` : ""}`,
    );
    opts.respond(
      false,
      undefined,
      errorShape(ErrorCodes.UNAVAILABLE, "Owner-device mail could not be delivered", {
        retryable: true,
      }),
    );
  }
}
