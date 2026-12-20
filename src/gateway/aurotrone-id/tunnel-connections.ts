type TunnelConnection = { peerKey: string; closed: AbortSignal };

export type RunOwnerConnections = () => ReadonlySet<string>;

const connections = new Map<string, TunnelConnection>();
let runOwners: RunOwnerConnections | undefined;

function prune(): void {
  if (!runOwners) {
    return;
  }
  let owners: ReadonlySet<string> | undefined;
  for (const [connId, entry] of connections) {
    if (!entry.closed.aborted) {
      continue;
    }
    owners ??= runOwners();
    if (!owners.has(connId)) {
      connections.delete(connId);
    }
  }
}

export function setOIdRunOwnerConnections(next: RunOwnerConnections | undefined): void {
  runOwners = next;
}

export function recordOIdTunnelConnection(
  connId: string,
  peerKey: string,
  closed: AbortSignal,
): void {
  prune();
  connections.set(connId, { peerKey, closed });
}

export function oIdTunnelConnectionsOf(peerKeys: readonly string[]): string[] {
  prune();
  const ids: string[] = [];
  for (const [connId, entry] of connections) {
    if (peerKeys.includes(entry.peerKey)) {
      ids.push(connId);
    }
  }
  return ids;
}

export function resetOIdTunnelConnectionsForTest(): void {
  connections.clear();
  runOwners = undefined;
}
