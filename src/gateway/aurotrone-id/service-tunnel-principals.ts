import { isIrohEndpointKey } from "../../../packages/o-id-protocol/src/index.js";
import type { OIdAuthority } from "./authority.js";
import {
  clawOriginOfRecord,
  setOIdClawOriginResolver,
  setOIdLinkOriginResolver,
} from "./claw-origin.js";
import { setOIdOwnerAccountResolver } from "./owner-account.js";
import type { PublishOutcome } from "./publisher.js";
import type { OIdStatus } from "./service-status.js";
import {
  type ScheduledOwnerLookup,
  setOIdTunnelPrincipalLookup,
  setOIdMemberAccountLookup,
  setOIdNodeDescriptionLookup,
  setOIdTunnelActivityRecorder,
  setOIdTunnelPrincipalResolver,
} from "./tunnel-principal.js";

const LINK_REFUSALS = new Set(["binding_superseded", "keys_missing", "key_mismatch"]);

export function createTunnelPrincipalPublisher(params: {
  authority: () => Promise<OIdAuthority>;
  current: () => OIdAuthority | undefined;
  enabled: () => boolean;
  scheduledOwner: ScheduledOwnerLookup;
  status: () => OIdStatus;
  warn: (message: string) => void;
}) {
  let linkRefused = false;
  const serving = () => {
    const status = params.status();
    return (
      !linkRefused &&
      status.state === "on" &&
      status.tunnel.state !== "stopped" &&
      status.tunnel.state !== "unavailable"
    );
  };
  return {
    observePublication(outcome: PublishOutcome): PublishOutcome {
      if (outcome.state === "published") {
        linkRefused = false;
      } else if (outcome.state === "failed" && LINK_REFUSALS.has(outcome.code)) {
        linkRefused = true;
      }
      return outcome;
    },
    publish(): void {
      if (!params.enabled()) {
        return;
      }
      setOIdMemberAccountLookup(
        (accountId) =>
          params.enabled() &&
          (Object.hasOwn(params.current()?.current()?.authority?.members ?? {}, accountId) ||
            params
              .current()
              ?.current()
              ?.client_trust?.subjects.some(
                (s) => s.member && s.registration.accountId === accountId,
              ) === true),
      );
      setOIdTunnelPrincipalResolver(async (peerKey) => {
        const owner = await params.authority();
        if (!params.enabled()) {
          return undefined;
        }
        const principal = await owner.resolvePeer(peerKey);
        if (principal) {
          void owner
            .recordSeen(peerKey)
            .catch((error: unknown) =>
              params.warn(`o-id: could not record device activity: ${String(error)}`),
            );
        }
        return principal;
      });
      setOIdTunnelPrincipalLookup(
        (peerKey) => (params.enabled() ? params.current()?.currentPeer(peerKey) : undefined),
        async () => {
          if (params.enabled()) {
            await params.authority();
          }
        },
        params.scheduledOwner,
      );
      setOIdNodeDescriptionLookup((peerKey) =>
        params.enabled() && isIrohEndpointKey(peerKey)
          ? (params
              .current()
              ?.current()
              ?.client_trust?.nodes?.find((n) => n.peerKey === peerKey)?.description ??
            params.current()?.current()?.authority?.nodes[peerKey]?.description)
          : undefined,
      );
      setOIdTunnelActivityRecorder((peerKey) => {
        if (params.enabled()) {
          void params
            .current()
            ?.recordSeen(peerKey)
            .catch((error: unknown) =>
              params.warn(`o-id: could not record device activity: ${String(error)}`),
            );
        }
      });
      setOIdClawOriginResolver(() =>
        params.enabled() ? clawOriginOfRecord(params.current()?.current()) : undefined,
      );
      setOIdLinkOriginResolver(() => {
        const record = params.current()?.current();
        return params.enabled() &&
          serving() &&
          record?.binding &&
          record.discovery.published_binding_seq >= record.binding.body.binding_seq
          ? clawOriginOfRecord(record)
          : undefined;
      });
      setOIdOwnerAccountResolver(() =>
        params.enabled()
          ? (params.current()?.current()?.client_trust?.publicBinding?.accountId ??
            params.current()?.current()?.discovery.owner_account_id ??
            undefined)
          : undefined,
      );
    },
    stop(): void {
      setOIdMemberAccountLookup(undefined);
      setOIdNodeDescriptionLookup(undefined);
      setOIdTunnelActivityRecorder(undefined);
      setOIdTunnelPrincipalResolver(undefined);
      setOIdTunnelPrincipalLookup(undefined);
      setOIdClawOriginResolver(undefined);
      setOIdLinkOriginResolver(undefined);
      setOIdOwnerAccountResolver(undefined);
    },
  };
}
