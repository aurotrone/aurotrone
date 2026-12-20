import type {
  MemberRole,
  NodeDescription,
} from "../../../packages/o-id-protocol/src/statements/types.js";
import type { GatewayOperatorRoleDefinition } from "../../config/types.gateway.js";
import { freezeJsonSnapshot } from "../../shared/immutable-data.js";
import { notifyListeners, registerListener } from "../../shared/listeners.js";
import { OperatorRefusalError } from "../operator-refusal.js";
import { sameScheduleLineage, type GenerationLineage } from "./schedule-lineage.js";

type Listing = { auroId: string; rootPub: string; listedSeq: number; ownerDevice?: string };
type ClientAuthority = Listing | (GenerationLineage & { grantId: string });

export type OIdTunnelPrincipal =
  | { kind: "owner"; peerKey: string; authority?: ClientAuthority }
  | { kind: "node"; peerKey: string; authority?: ClientAuthority }
  | {
      kind: "member";
      peerKey: string;
      accountId: string;
      role: MemberRole;
      authority?: ClientAuthority;
    };

export function sameAuthority(a: ClientAuthority, b: ClientAuthority) {
  if (!sameScheduleLineage(a, b)) {
    return false;
  }
  if ("v" in a || "v" in b) {
    return "v" in a && "v" in b && a.grantId === b.grantId;
  }
  return a.listedSeq === b.listedSeq && a.ownerDevice === b.ownerDevice;
}

export type OIdTunnelPrincipalResolver = (
  peerKey: string,
) => Promise<OIdTunnelPrincipal | undefined>;

export type OIdTunnelPrincipalLookup = (
  peerKey: string,
) => OIdTunnelPrincipal | undefined;

let resolver: OIdTunnelPrincipalResolver | undefined;
export type ScheduledOwnerLookup = (
  peerKey: string,
  recorded: OIdTunnelPrincipal,
) => (GenerationLineage & { grantId: string }) | undefined | null;
let scheduledOwner: ScheduledOwnerLookup | undefined;
let lookup: OIdTunnelPrincipalLookup | undefined;
let prepareLookup: (() => Promise<void>) | undefined;
let recordActivity: ((peerKey: string) => void) | undefined;
let memberAccountLookup: ((accountId: string) => boolean) | undefined;

export function setOIdMemberAccountLookup(
  next: ((accountId: string) => boolean) | undefined,
): void {
  memberAccountLookup = next;
}

export function isOIdProfileMember(accountIds: readonly string[] | undefined): boolean {
  return accountIds?.some((accountId) => memberAccountLookup?.(accountId) === true) ?? false;
}
const changes = new Set<() => void>();

export function notifyOIdTunnelPrincipalsChanged(): void {
  notifyListeners(changes, undefined);
}

export function onOIdTunnelPrincipalsChanged(listener: () => void): () => void {
  return registerListener(changes, listener);
}

export function setOIdTunnelPrincipalResolver(
  next: OIdTunnelPrincipalResolver | undefined,
): void {
  resolver = next;
}

export function isOIdTunnelPrincipalAdmitted(
  principal: OIdTunnelPrincipal | undefined,
): principal is OIdTunnelPrincipal {
  return principal !== undefined;
}

export async function resolveOIdTunnelPrincipal(
  peerKey: string,
): Promise<OIdTunnelPrincipal | undefined | null> {
  if (!resolver) {
    return null;
  }
  const principal = await resolver(peerKey);
  return isOIdTunnelPrincipalAdmitted(principal) ? principal : undefined;
}

export function setOIdTunnelPrincipalLookup(
  next: OIdTunnelPrincipalLookup | undefined,
  prepare?: () => Promise<void>,
  currentScheduledOwner?: ScheduledOwnerLookup,
): void {
  scheduledOwner = currentScheduledOwner;
  lookup = next;
  prepareLookup = prepare;
  notifyOIdTunnelPrincipalsChanged();
}

export async function prepareOIdTunnelPrincipalLookup(): Promise<OIdTunnelPrincipalLookup> {
  await prepareLookup?.();
  return (peerKey) => {
    const principal = lookup?.(peerKey);
    return isOIdTunnelPrincipalAdmitted(principal) ? principal : undefined;
  };
}

export function readOIdTunnelPrincipal(
  peerKey: string,
): OIdTunnelPrincipal | undefined | null {
  return lookup ? lookup(peerKey) : null;
}

const channelGuards = new WeakMap<OIdTunnelPrincipal, () => boolean>();

export function guardBrowserChannel(principal: OIdTunnelPrincipal, current: () => boolean) {
  channelGuards.set(principal, current);
}

export function browserChannelGuard(principal: OIdTunnelPrincipal) {
  return channelGuards.get(principal);
}

export function snapshotTunnelPrincipal(principal: OIdTunnelPrincipal) {
  return browserChannelGuard(principal)
    ? principal
    : freezeJsonSnapshot(structuredClone(principal));
}

export function isOIdTunnelPrincipalCurrent(principal: OIdTunnelPrincipal): boolean {
  if (!isOIdTunnelPrincipalAdmitted(principal)) {
    return false;
  }
  const channel = browserChannelGuard(principal);
  if (channel) {
    return channel();
  }
  const current = lookup?.(principal.peerKey);
  if (!current || current.kind !== principal.kind) {
    return false;
  }
  const original = principal.authority;
  const live = current.authority;
  if (live && "v" in live && (!original || current.peerKey !== principal.peerKey)) {
    return false;
  }
  if (original && (!live || !sameAuthority(original, live))) {
    return false;
  }
  return (
    current.kind === "owner" ||
    current.kind === "node" ||
    (principal.kind === "member" && current.accountId === principal.accountId)
  );
}

export function isOIdScheduledPrincipalCurrent(
  principal: OIdTunnelPrincipal,
): boolean | null {
  if (
    scheduledOwner &&
    principal.kind !== "node" &&
    principal.authority &&
    "v" in principal.authority &&
    !browserChannelGuard(principal)
  ) {
    const current = scheduledOwner(principal.peerKey, principal);
    return current === null
      ? null
      : current !== undefined && sameAuthority(principal.authority, current);
  }
  return isOIdTunnelPrincipalCurrent(principal);
}

export function isSameOIdTunnelPrincipal(
  left: OIdTunnelPrincipal | undefined,
  right: OIdTunnelPrincipal | undefined,
): boolean {
  if (!left || !right) {
    return left === right;
  }
  const a = left.authority;
  const b = right.authority;
  if (!a || !b || left.peerKey !== right.peerKey || left.kind !== right.kind) {
    return false;
  }
  if (!sameAuthority(a, b)) {
    return false;
  }
  if (left.kind === "member" && right.kind === "member") {
    return left.accountId === right.accountId;
  }
  return true;
}

export function oIdTunnelUser(principal: OIdTunnelPrincipal): string | undefined {
  return principal.kind === "member" ? `o-id:${principal.accountId}` : undefined;
}

export function oIdTunnelRolePolicy(
  principal: OIdTunnelPrincipal | Pick<OIdTunnelPrincipal, "kind"> | undefined,
): GatewayOperatorRoleDefinition | undefined {
  return principal?.kind === "node"
    ? { scopes: [], agents: [], sessions: { others: "none" } }
    : undefined;
}

export function oIdSubjectRolePolicy(
  principal: OIdTunnelPrincipal | Pick<OIdTunnelPrincipal, "kind"> | undefined,
  resolveProfileRole: () => GatewayOperatorRoleDefinition | undefined,
): GatewayOperatorRoleDefinition | undefined {
  if (principal?.kind === "owner") {
    return undefined;
  }
  return (
    oIdTunnelRolePolicy(principal) ??
    resolveProfileRole() ??
    (principal?.kind === "member"
      ? { scopes: [], agents: [], sessions: { others: "none" } }
      : undefined)
  );
}

export function currentOwnerDevicePrincipal(
  client:
    | {
        connId?: string;
        internal?: {
          oIdPrincipal?: OIdTunnelPrincipal;
          syntheticClient?: boolean;
          remoteIngressPrincipal?: unknown;
        };
      }
    | null
    | undefined,
): OIdTunnelPrincipal | undefined {
  const principal = client?.internal?.oIdPrincipal;
  return principal?.kind === "owner" &&
    client?.connId &&
    !client.internal?.syntheticClient &&
    !client.internal?.remoteIngressPrincipal &&
    isOIdTunnelPrincipalCurrent(principal)
    ? principal
    : undefined;
}

export class OIdPrincipalChangedError extends OperatorRefusalError {
  constructor() {
    super("sign-in-ended");
  }
}

export async function prepareOIdTunnelPrincipal(
  principal: OIdTunnelPrincipal,
): Promise<void> {
  if (!browserChannelGuard(principal)) {
    await prepareLookup?.();
  }
  if (!isOIdTunnelPrincipalCurrent(principal)) {
    throw new OIdPrincipalChangedError();
  }
}

export function recordOIdTunnelActivity(principal: OIdTunnelPrincipal): void {
  if (isOIdTunnelPrincipalCurrent(principal)) {
    recordActivity?.(principal.peerKey);
  }
}

export function setOIdTunnelActivityRecorder(next: typeof recordActivity): void {
  recordActivity = next;
}

let nodeDescription: ((peerKey: string) => NodeDescription | undefined) | undefined;

export function setOIdNodeDescriptionLookup(next: typeof nodeDescription): void {
  nodeDescription = next;
}

export function AurotroneIdNodeDescription(peerKey: string): NodeDescription | undefined {
  return nodeDescription?.(peerKey);
}
