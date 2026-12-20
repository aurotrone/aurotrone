import {
  getRpcSourceIdentity,
  isRpcSourceActive,
  listRpcSourceEntries,
} from "../../sessions/session-controller.rpc-sources.js";
import type { GatewayWsClient } from "../server/ws-types.js";
import { oIdTunnelConnectionsOf } from "./tunnel-connections.js";

type OIdPeerRun = { runId: string; sessionKey: string };

export type OIdPeerActivity = {
  connections: number;
  lastSeenAt: number | null;
  runs: OIdPeerRun[];
};

export type OIdMemberActivityReader = {
  describe: (peerKeys: readonly string[]) => Record<string, OIdPeerActivity>;
};

function connectionActivityAt(client: GatewayWsClient): number | undefined {
  const times = [
    client.connectionLastActivityAt,
    client.personPresence?.lastActivityAt,
    client.personPresence?.onlineSince,
  ].filter((value): value is number => typeof value === "number");
  return times.length > 0 ? Math.max(...times) : undefined;
}

export function createOIdMemberActivity(params: {
  clients: () => Iterable<GatewayWsClient>;
  now?: () => number;
}): OIdMemberActivityReader {
  const now = params.now ?? Date.now;
  const lastSeen = new Map<string, number>();
  return {
    describe(peerKeys) {
      const activity = new Map<string, OIdPeerActivity>(
        peerKeys.map((key) => [key, { connections: 0, lastSeenAt: null, runs: [] }]),
      );
      const keyOfConnection = new Map<string, string>();
      for (const key of peerKeys) {
        for (const connId of oIdTunnelConnectionsOf([key])) {
          keyOfConnection.set(connId, key);
        }
      }
      for (const client of params.clients()) {
        const key = client.internal?.oIdPeerKey;
        const entry = key ? activity.get(key) : undefined;
        if (!key || !entry) {
          continue;
        }
        entry.connections += 1;
        keyOfConnection.set(client.connId, key);
        const seen = connectionActivityAt(client) ?? now();
        lastSeen.set(key, Math.max(lastSeen.get(key) ?? 0, seen));
      }
      for (const [runId, ref] of listRpcSourceEntries()) {
        const connectionId = ref.adapter.requester?.connectionId;
        const key = connectionId ? keyOfConnection.get(connectionId) : undefined;
        const entry = key ? activity.get(key) : undefined;
        if (!entry || !isRpcSourceActive(ref)) {
          continue;
        }
        entry.runs.push({ runId, sessionKey: getRpcSourceIdentity(ref).sessionKey });
      }
      for (const [key, entry] of activity) {
        entry.lastSeenAt = lastSeen.get(key) ?? null;
      }
      return Object.fromEntries(activity);
    },
  };
}
