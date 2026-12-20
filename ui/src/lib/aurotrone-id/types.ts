import type {
  MemberDeviceApprover,
  MemberRole,
  SignedStatement,
} from "../../../../packages/o-id-protocol/src/index.ts";
import type { OIdLinkPreparation } from "./link.ts";

export type OIdPublication =
  | { state: "published"; ownerAccountId: string | null; snapshotSeq: number }
  | { state: "needs_enrollment_code" }
  | { state: "failed"; code: string; message: string; retryable?: boolean; retryAt?: number };

export type OIdStatusResult = {
  status: {
    state: "off" | "unconfigured" | "on" | "keys_refused" | "failed" | "standby";
    tunnel?: { state: string; relayOnline?: boolean };
    key?: "endpoint" | "gateway";
    hostname?: string;
    reason?:
      | "keys_missing"
      | "key_mismatch"
      | "held_elsewhere"
      | "stale"
      | "unreachable"
      | "checking";
  };
  link: {
    version?: 2;
    accountUnlinkUrl?: string;
    linked: boolean;
    auroId?: string;
    hostname?: string;
    rootPub?: string;
  };
  channel: "local_operator" | "tunnel" | null;
  remoteAccessSetup: "local" | "personal_admin" | null;
  publication?: OIdPublication;
  accountSignIn: "popup" | "device" | null;
  owner?: boolean;
  ownerDeviceCount?: number;
  connection?: OIdConnection;
  services: {
    issuerUrl: string | null;
    discoveryUrl: string | null;
    loaderDomain: string | null;
    clientId?: string | null;
  };
};

type OIdConnection =
  | { kind: "local"; accountEmail?: string | null; accountName?: string | null }
  | { kind: "none" }
  | {
      kind: "owner";
      deviceLabel: string | null;
      ownerAccountId: string | null;
      accountEmail?: string | null;
      accountName?: string | null;
    }
  | {
      kind: "member";
      role: MemberRole;
      accountId: string;
      email: string | null;
      displayName: string | null;
      invitedBy?: { name: string | null; email: string | null } | null;
    };

export type OIdPeopleLink = OIdStatusResult["link"] & {
  seq?: number;
  members?: Array<{
    accountId: string;
    displayName: string | null;
    email: string | null;
    devices?: Array<{ peerKey: string; approvedBy: MemberDeviceApprover | null }>;
  }>;
  recoveryUses?: OIdRecoveryUse[];
  ownerDevices?: OIdOwnerDevice[];
  publication?: OIdPublication;
  invites?: OIdPendingInvite<{
    reported: { email: string | null; displayName: string | null };
  }>[];
  nodeInvites?: OIdPendingInvite[];
  browserRequests?: {
    requestId: string;
    accountId: string;
    displayName: string | null;
    email: string | null;
    label: string;
    location: string | null;
    requestedAt: number;
    expiresAt: number;
  }[];
};

export type OIdRecoveryUse = {
  seq: number;
  accountId: string;
  memberName: string;
  deviceLabel: string;
  peerKey: string;
  peerFp: string;
  usedAt: number;
};

type OIdPendingInvite<Pending = unknown> = {
  inviteId: string;
  label: string;
  status: "open" | "pending" | "approved" | "denied" | "expired";
  pending?: Pending & { requestedAt: number; decideBy: number };
};

export type OIdOwnerDevice = {
  devicePub: string;
  deviceFp: string;
  label: string;
  peerKeys: string[];
  approvedBy: string;
  nodePeerKey?: string;
  lastSeen: number;
  cert: SignedStatement<"OwnerDeviceCert">;
};

export type OIdSignedIn = {
  sub: string;
  email: string | null;
  name: string | null;
  exp: number;
  idToken: string;
};

export type { OIdLinkPreparation };
