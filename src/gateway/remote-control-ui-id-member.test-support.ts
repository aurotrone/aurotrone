import { on, once } from "node:events";
import type { Server } from "node:http";
import path from "node:path";
import { assert, expect } from "vitest";
import { WebSocket } from "ws";
import {
  formatIrohEndpointKey,
  INGRESS_HEADERS,
} from "../../packages/o-id-protocol/src/index.js";
import { upsertSessionEntryCore } from "../config/sessions/session-accessor.js";
import {
  ensureCanonicalUserProfileForOIdIdentity,
  setCanonicalUserProfileRole,
} from "../state/user-profile-writes.js";
import type { OTestState } from "../test-utils/o-test-state.js";
import { readStoredAuro, writeStoredAuro } from "./o-id/auro-store.js";
import { setDeviceTokenBindingOwner } from "./o-id/device-token-binding.js";
import { startOIdIngressListener } from "./o-id/ingress-listener.js";
import { linkedAuro } from "./o-id/o-id.test-support.js";
import { createOIdRemovalEffects } from "./o-id/removal-effects.js";
import { createOIdService } from "./o-id/service.js";
import {
  setOIdTunnelPrincipalLookup,
  setOIdTunnelPrincipalResolver,
} from "./o-id/tunnel-principal.js";
import { invalidateOperatorRolePolicy } from "./operator-role-policy.js";
import type { Peer, IngressFrame } from "./remote-control-ui-ingress.integration.test-support.js";
import type { GatewayRequestContext } from "./server-methods/types.js";
import type { GatewayClientRegistry } from "./server/client-registry.js";

export async function createIdRelayMember(params: {
  state: OTestState;
  clients: GatewayClientRegistry;
  context: GatewayRequestContext;
  gatewayServer: () => Server;
  origin: string;
}) {
  const accountId = "relay-member";
  const peerKey = formatIrohEndpointKey(new Uint8Array(32).fill(187));
  const profile = await ensureCanonicalUserProfileForOIdIdentity({ accountId });
  await setCanonicalUserProfileRole(profile.id, "admin", {
    onCommitted: invalidateOperatorRolePolicy,
  });
  await upsertSessionEntryCore(
    { agentId: "main", sessionKey: `agent:main:ingress-${profile.id}` },
    {
      sessionId: `ingress-${profile.id}`,
      updatedAt: Date.now(),
      createdActor: { type: "human", source: "profile", id: profile.id },
      visibility: "draft",
    },
  );
  const auro = await linkedAuro({ read: readStoredAuro, write: writeStoredAuro });
  expect(
    await auro.authority.submit(
      await auro.sign({
        op: "add",
        account_id: accountId,
        role: "operator",
        peer_keys: [peerKey],
        invite_id: null,
      }),
      "tunnel",
    ),
  ).toMatchObject({ ok: true });
  setDeviceTokenBindingOwner({
    lookup: (id, role) => auro.authority.tokenBinding(id, role),
    record: (id, role, key) => auro.authority.bindToken(id, role, key),
    forget: (tokens) => auro.authority.unbindTokens(tokens),
    reportMismatch() {},
  });
  setOIdTunnelPrincipalResolver((key) => auro.authority.resolvePeer(key));
  setOIdTunnelPrincipalLookup(
    (key) => auro.authority.currentPeer(key),
    async () => {
      await auro.authority.load();
    },
  );
  const service = createOIdService({
    getConfig: () => ({ enabled: true }),
    getStateDir: () => params.state.stateDir,
    getGatewayServer: params.gatewayServer,
    createAuthority: async () => auro.authority,
    log: { info() {}, warn() {} },
  });
  service.bindEffects(async () =>
    createOIdRemovalEffects({
      clients: () => params.clients,
      context: () => params.context,
      log: { warn() {} },
    }),
  );
  const tunnel = await startOIdIngressListener({
    socketPath: path.join(params.state.stateDir, "relay-id", "ingress.sock"),
    gatewayServer: params.gatewayServer,
    log: { warn() {} },
  });
  let socket: WebSocket | undefined;
  return {
    profileId: profile.id,
    async open(): Promise<Peer> {
      socket = new WebSocket(`ws+unix:${tunnel.socketPath}:/auro`, {
        origin: params.origin,
        headers: {
          [INGRESS_HEADERS.proxyToken]: tunnel.proxyToken,
          [INGRESS_HEADERS.peerKey]: peerKey,
        },
      });
      const active = socket;
      const messages = on(active, "message");
      await once(active, "open");
      return {
        send: (frame) =>
          new Promise<void>((resolve, reject) => {
            active.send(JSON.stringify(frame), (error) => (error ? reject(error) : resolve()));
          }),
        read: async () => {
          const frame = await messages.next();
          assert(!frame.done, "ID socket closed before its response");
          return JSON.parse(String(frame.value[0])) as IngressFrame;
        },
        close: async () => {
          active.close();
          await messages.return?.();
        },
      };
    },
    async remove() {
      assert(socket, "Missing admitted ID socket");
      const closed = once(socket, "close");
      expect(
        await service.submitStatement(
          "tunnel",
          await auro.sign({
            op: "remove",
            account_id: accountId,
          }),
        ),
      ).toMatchObject({ ok: true });
      await closed;
      expect((await readStoredAuro())?.authority?.members).not.toHaveProperty(accountId);
    },
    async close() {
      socket?.terminate();
      await service.stop();
      setDeviceTokenBindingOwner(undefined);
      setOIdTunnelPrincipalResolver(undefined);
      setOIdTunnelPrincipalLookup(undefined);
      await tunnel.close();
    },
  };
}
