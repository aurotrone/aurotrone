import { createServer, type RequestListener } from "node:http";
import { reserveTestPortListener } from "../../../src/test-utils/port-claims.js";
import type { OTestInstance } from "../../../test/helpers/o-test-instance.ts";
import { runQaGatewayFixture } from "../../../test/helpers/qa-gateway-cleanup.ts";

export async function listenChatProvider(handleRequest: RequestListener) {
  const { claim, listener, releaseListener } = await reserveTestPortListener({
    offsets: [0],
    createListener: () => createServer(handleRequest),
  });
  return {
    port: claim.port,
    cleanup: [
      async () => {
        listener.closeAllConnections();
        await releaseListener();
      },
      () => claim.release(),
    ],
  };
}

export async function startChatGatewayServer(
  createInstance: () => Promise<OTestInstance>,
  providerCleanup: Array<() => unknown>,
  beforeStart?: (instance: OTestInstance) => void | Promise<void>,
) {
  let instance: OTestInstance | undefined;
  const close = () => runQaGatewayFixture(async () => instance?.cleanup(), ...providerCleanup);
  try {
    instance = await createInstance();
    if (beforeStart) {
      await beforeStart(instance);
    }
    await instance.startGateway();
    return { instance, baseUrl: `http://127.0.0.1:${instance.port}/`, close };
  } catch (error) {
    return runQaGatewayFixture(async (): Promise<never> => {
      throw error;
    }, close);
  }
}
