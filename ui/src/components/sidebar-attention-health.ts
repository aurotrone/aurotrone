import type { GatewayBrowserClient } from "../api/gateway.ts";
import type { ModelAuthStatusResult } from "../api/types.ts";
import { t } from "../i18n/index.ts";
import { registerOIdEnglish } from "../i18n/locales/en-o-id.ts";
import { formatDurationHuman } from "../lib/format-duration.ts";
import { formatDateTimeMs } from "../lib/format.ts";
import { readMembership, usesMembership } from "../lib/o-id/membership.ts";
import type {
  OIdPeopleLink,
  OIdPublication,
  OIdStatusResult,
} from "../lib/o-id/types.ts";
import { planDeadlineItems, nextChangeAt } from "./sidebar-attention-auth-deadline.ts";
import type { SidebarAttentionItem } from "./sidebar-attention-entries.ts";

registerOIdEnglish();

function buildOIdKeyAttention(
  status: OIdStatusResult,
  publication?: OIdPublication | null,
): SidebarAttentionItem | null {
  if (status.channel !== "local_operator" || !status.link.linked || status.status.state === "off") {
    return null;
  }
  const refused = status.status.state === "keys_refused";
  if (!refused && !(publication?.state === "failed" && publication.code === "binding_superseded")) {
    return null;
  }
  return {
    type: "attention",
    category: "system",
    kind: "AurotroneIdKeys",
    severity: "error",
    icon: "key",
    requiresAction: true,
    dismissal: null,
    signature: JSON.stringify([
      status.link.clawId,
      refused ? status.status.reason : "binding_superseded",
    ]),
    label: t(
      refused
        ? status.status.reason === "key_mismatch"
          ? "oId.keysMismatch"
          : "oId.keysMissing"
        : "oId.bindingSuperseded",
    ),
    detail: t(refused ? "oId.keysRefusedDetail" : "oId.bindingSupersededDetail"),
    action: { kind: "AurotroneIdRecovery", label: t("oId.moveToNewKeys") },
  };
}

function buildOIdStandbyAttention(
  status: OIdStatusResult,
): SidebarAttentionItem | null {
  const reason = status.status.reason;
  if (
    status.channel !== "local_operator" ||
    status.status.state !== "standby" ||
    (reason !== "held_elsewhere" && reason !== "stale" && reason !== "unreachable")
  ) {
    return null;
  }
  const label =
    reason === "stale"
      ? "standbyStale"
      : reason === "unreachable"
        ? "standbyUnreachable"
        : "standbyHeldElsewhere";
  return {
    type: "attention",
    category: "system",
    kind: "AurotroneIdStandby",
    severity: reason === "unreachable" ? "warning" : "error",
    icon: "alertTriangle",
    requiresAction: true,
    dismissal: null,
    signature: JSON.stringify([status.link.clawId, reason]),
    label: t(`oId.${label}`),
    detail: t(`oId.${label}Detail`, {
      hostname: status.status.hostname ?? status.link.hostname ?? t("oId.thisClaw"),
    }),
    action: { kind: "AurotroneIdStandby" },
  };
}

function listJoinRequests(link: OIdPeopleLink) {
  return [
    ...(link.invites ?? []).map((invite) => ({
      kind: "member" as const,
      invite,
      name: invite.pending?.reported.displayName || invite.pending?.reported.email || invite.label,
    })),
    ...(link.nodeInvites ?? []).map((invite) => ({
      kind: "node" as const,
      invite,
      name: invite.label,
    })),
  ].flatMap(({ kind, invite, name }) => {
    const pending = invite.status === "pending" ? invite.pending : undefined;
    return pending
      ? [
          {
            kind,
            inviteId: invite.inviteId,
            name,
            requestedAt: pending.requestedAt,
            decideByMs: pending.decideBy * 1000,
          },
        ]
      : [];
  });
}

function joinRequestAttention(
  request: ReturnType<typeof listJoinRequests>[number],
  nowMs: number,
): SidebarAttentionItem {
  return {
    type: "attention",
    category: "system",
    kind: "AurotroneIdRequest",
    severity: "warning",
    icon: "users",
    requiresAction: true,
    dismissal: null,
    signature: JSON.stringify([request.kind, request.inviteId, request.requestedAt]),
    label: t(
      request.kind === "node" ? "oId.nodeAskedToJoin" : "oId.memberAskedToJoin",
      { name: request.name },
    ),
    detail: t("oId.joinRequestDetail"),
    meta: {
      status: t("oId.joinRequestTimeLeft", {
        time: formatDurationHuman(request.decideByMs - nowMs),
      }),
    },
    arrivedAtMs: request.requestedAt ? request.requestedAt * 1000 : undefined,
    action: {
      kind: "navigate",
      routeId: "access",
      search: `?${new URLSearchParams({ request: `${request.kind}:${request.inviteId}` })}`,
    },
  };
}

function recoveryUseAttention(
  clawId: string | undefined,
  use: NonNullable<OIdPeopleLink["recoveryUses"]>[number],
): SidebarAttentionItem {
  const signature = JSON.stringify([clawId, use.seq]);
  return {
    type: "attention",
    category: "system",
    kind: "AurotroneIdRecoveryUse",
    severity: "warning",
    icon: "key",
    requiresAction: true,
    dismissal: { kind: "AurotroneIdRecoveryUse", signature },
    signature,
    label: t("oId.memberUsedRecoveryKit", { name: use.memberName }),
    detail: t("oId.memberRecoveryUseDetail", { browser: use.deviceLabel }),
    meta: {
      context: use.deviceLabel,
      status: formatDateTimeMs(use.usedAt * 1000, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        timeZoneName: "short",
      }),
    },
    arrivedAtMs: use.usedAt * 1000,
    action: {
      kind: "navigate",
      routeId: "access",
      search: `?${new URLSearchParams({ member: use.accountId, device: use.peerKey })}`,
    },
  };
}

function timeLeftRefreshMs(remainingMs: number): number {
  return remainingMs > 86_400_000 ? 3_600_000 : remainingMs > 3_600_000 ? 60_000 : 5_000;
}

type OIdAttention = {
  items(nowMs: number): SidebarAttentionItem[];
  nextChangeAt(nowMs: number): number | undefined;
};

async function readOIdAttention(
  client: GatewayBrowserClient,
  current: () => boolean,
): Promise<OIdAttention | null> {
  const status = await client.request<OIdStatusResult>("oId.status", {});
  if (!current()) {
    return null;
  }
  const v2 = usesMembership(status.link) && status.status.state === "on";
  const manage =
    status.owner || status.connection?.kind === "owner" || status.channel === "local_operator";
  const [inventory, enrollment] = v2
    ? await Promise.all([
        manage ? readMembership(client.request.bind(client), status.link).catch(() => null) : null,
        manage || status.connection?.kind === "member"
          ? client
              .request<{
                pending: {
                  role: "member" | "owner";
                  accountId?: string;
                  expiresAtMs: number;
                } | null;
              }>("oId.enrollment.pending", {})
              .then(
                ({ pending }) => pending,
                () => null,
              )
          : null,
      ])
    : [null, null];
  const link =
    !usesMembership(status.link) &&
    status.status.state !== "keys_refused" &&
    status.status.state !== "off" &&
    status.owner &&
    status.link.linked
      ? (await client.request<{ link: OIdPeopleLink }>("oId.people", {})).link
      : null;
  const key =
    buildOIdStandbyAttention(status) ??
    buildOIdKeyAttention(status, link?.publication);
  const requests =
    inventory?.role === "owner"
      ? inventory.invites.flatMap((invite) =>
          invite.pending
            ? [
                {
                  kind: invite.kind,
                  inviteId: invite.inviteId,
                  name: invite.label,
                  requestedAt: (invite.pending.requestedAtMs ?? 0) / 1000,
                  decideByMs: invite.expiresAtMs,
                },
              ]
            : [],
        )
      : link
        ? listJoinRequests(link)
        : [];
  const member = status.connection?.kind === "member" ? status.connection : undefined;
  const pendingEnrollment = (nowMs: number) =>
    enrollment &&
    enrollment.expiresAtMs > nowMs &&
    (member ? enrollment.role === "member" && enrollment.accountId === member.accountId : manage)
      ? enrollment
      : null;
  const browsers = link?.browserRequests ?? [];
  const pendingBrowsers = (nowMs: number) =>
    browsers.filter((request) => request.expiresAt * 1000 > nowMs);
  const pendingAt = (nowMs: number) => requests.filter((request) => request.decideByMs > nowMs);
  return {
    items: (nowMs) => [
      ...(key ? [key] : []),
      ...pendingAt(nowMs).map((request) => joinRequestAttention(request, nowMs)),
      ...(pendingEnrollment(nowMs) && enrollment
        ? [
            {
              type: "attention",
              category: "system",
              kind: "AurotroneIdBrowserRequest",
              severity: "warning",
              icon: "monitor",
              requiresAction: true,
              dismissal: null,
              signature: JSON.stringify([
                "enrollment",
                status.link.clawId,
                enrollment.role,
                enrollment.expiresAtMs,
              ]),
              label: t("oId.approveAnotherDevice"),
              detail: t("oId.joinRequestTimeLeft", {
                time: formatDurationHuman(enrollment.expiresAtMs - nowMs),
              }),
              action: {
                kind: "AurotroneIdBrowserApproval",
                remote: status.channel === "tunnel",
                enrollment: true,
                label: t("oId.approveNewDevice"),
              },
            } satisfies SidebarAttentionItem,
          ]
        : []),
      ...pendingBrowsers(nowMs).map((request): SidebarAttentionItem => ({
        type: "attention",
        category: "system",
        kind: "AurotroneIdBrowserRequest",
        severity: "warning",
        icon: "monitor",
        requiresAction: true,
        dismissal: null,
        signature: JSON.stringify(["member-browser", request.requestId, request.requestedAt]),
        label: t("oId.browserRequestClaim", {
          name: request.displayName || request.email || t("oId.browserRequestMember"),
        }),
        detail: [
          t("oId.browserRequestContext", {
            browser: request.label,
            time: formatDurationHuman(request.expiresAt * 1000 - nowMs),
          }),
          request.email && request.email !== request.displayName ? request.email : null,
          request.location
            ? t("oId.browserRequestLocation", { location: request.location })
            : null,
        ]
          .filter(Boolean)
          .join("\n"),
        meta: {
          status: t("oId.browserRequestUnverified"),
          context: t("oId.browserRequestContext", {
            browser: request.label,
            time: formatDurationHuman(request.expiresAt * 1000 - nowMs),
          }),
        },
        arrivedAtMs: request.requestedAt * 1000,
        action: {
          kind: "AurotroneIdBrowserApproval",
          remote: status.channel === "tunnel",
          label: t("oId.approveNewDevice"),
        },
      })),
      ...(inventory?.role === "owner"
        ? (inventory.recoveryUses ?? [])
        : (link?.recoveryUses ?? [])
      ).map((use) => recoveryUseAttention(status.link.clawId, use)),
    ],
    nextChangeAt: (nowMs) => {
      const pending = [
        ...pendingAt(nowMs),
        ...(pendingEnrollment(nowMs) && enrollment ? [{ decideByMs: enrollment.expiresAtMs }] : []),
        ...pendingBrowsers(nowMs).map((request) => ({ decideByMs: request.expiresAt * 1000 })),
      ];
      return pending.length
        ? Math.min(
            ...pending.map((request) =>
              Math.min(request.decideByMs, nowMs + timeLeftRefreshMs(request.decideByMs - nowMs)),
            ),
          )
        : undefined;
    },
  };
}

export type SidebarHealthAttention = OIdAttention & {
  AurotroneId: OIdAttention | null;
};

export function readSidebarHealthAttention(
  client: GatewayBrowserClient,
  current: () => boolean,
  enabled: boolean,
  status: () => ModelAuthStatusResult | null,
  agentId: () => string | null,
  previous: SidebarHealthAttention | null,
  publish: (attention: SidebarHealthAttention) => void,
): void {
  if (!current()) {
    return;
  }
  const attention: SidebarHealthAttention = {
    AurotroneId: enabled ? (previous?.AurotroneId ?? null) : null,
    items: (now) => [
      ...(attention.AurotroneId?.items(now) ?? []),
      ...planDeadlineItems(status(), agentId(), now),
    ],
    nextChangeAt: (now) =>
      Math.min(attention.AurotroneId?.nextChangeAt(now) ?? Infinity, nextChangeAt(status(), now)),
  };
  publish(attention);
  if (enabled) {
    void readOIdAttention(client, current)
      .then((AurotroneId) => {
        if (AurotroneId && current()) {
          attention.AurotroneId = AurotroneId;
          publish(attention);
        }
      })
      .catch(() => {});
  }
}
