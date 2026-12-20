import { normalizeProfileEmail } from "../../state/user-profile-email.kernel.js";
import { classifyTailscaleLogin } from "../../state/user-profiles-tailscale-login.js";
import type { OIdAccount } from "../o-id/auro-store.js";
import type { GatewayRequestHandlerOptions } from "./types.js";

function connectionVerifiedEmail(client: GatewayRequestHandlerOptions["client"]) {
  const login = client?.authenticatedUserId;
  if (!login || client.authenticatedUserIsTailscaleProvider) {
    return undefined;
  }
  const classified = classifyTailscaleLogin(login);
  return classified.kind === "email" ? normalizeProfileEmail(classified.email) : undefined;
}

function matchesConnectionEmail(
  client: GatewayRequestHandlerOptions["client"],
  account: OIdAccount,
) {
  const own = connectionVerifiedEmail(client);
  return Boolean(
    own &&
    account.emailVerified === true &&
    account.email?.trim() &&
    normalizeProfileEmail(account.email) === own,
  );
}

export async function resolveVerifiedProfileLink(
  opts: GatewayRequestHandlerOptions,
  profileId: string,
  account: OIdAccount,
  assertCurrent: () => void,
) {
  const { readOIdLinkedProfile, readOIdLinksOfProfile } =
    await import("../../state/user-profile-o-id.js");
  const binding = await readOIdLinkedProfile(account.sub);
  if (binding) {
    return binding.profileId === profileId ? "linked" : "linked_elsewhere";
  }
  if ((await readOIdLinksOfProfile(profileId)).length > 0) {
    return "profile_linked";
  }
  if (!matchesConnectionEmail(opts.client, account)) {
    return "link_approval_required";
  }
  const { linkCanonicalOIdUserProfile } =
    await import("../../state/user-profile-o-id.js");
  const linked = await linkCanonicalOIdUserProfile(
    { profileId, accountId: account.sub, email: account.email },
    { assertCurrent },
  );
  return linked.ok ? "linked" : linked.code;
}
