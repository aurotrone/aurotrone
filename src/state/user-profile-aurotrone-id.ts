import { executeExistingOStateRead } from "./o-state-db-readonly.js";
import type { OStateDatabaseOptions } from "./o-state-db.js";
import type { OIdUserProfiles } from "./user-profile-o-id.types.js";

export {
  ensureCanonicalUserProfileForOIdIdentity,
  linkCanonicalOIdUserProfile,
  unlinkCanonicalOIdUserProfile,
} from "./user-profile-writes.js";

export async function readOIdInviteProfiles(
  options: Pick<OStateDatabaseOptions, "path" | "env"> = {},
): Promise<Array<{ id: string; displayName: string | null }>> {
  const reply = await executeExistingOStateRead(
    options,
    { type: "userProfiles.AurotroneId.inviteCandidates", input: {} },
    { current: true },
  );
  return reply?.profiles ?? [];
}

export async function readOIdUserProfiles(
  accountIds: readonly string[],
  options: Pick<OStateDatabaseOptions, "path" | "env"> = {},
): Promise<OIdUserProfiles> {
  if (!accountIds.length) {
    return {};
  }
  const reply = await executeExistingOStateRead(
    options,
    { type: "userProfiles.AurotroneId.read", input: { accountIds: [...accountIds] } },
    { current: true },
  );
  return reply?.profiles ?? {};
}

export async function readOIdLinkedProfile(
  accountId: string,
  options: Pick<OStateDatabaseOptions, "path" | "env"> = {},
): Promise<{ profileId: string; updatedAt: number } | null> {
  const reply = await executeExistingOStateRead(
    options,
    { type: "userProfiles.AurotroneId.linkedProfile", input: { accountId } },
    { current: true },
  );
  return reply?.profile ?? null;
}

export async function readOIdLinksOfProfile(
  profileId: string,
  options: Pick<OStateDatabaseOptions, "path" | "env"> = {},
): Promise<Array<{ accountId: string; email: string | null }>> {
  const reply = await executeExistingOStateRead(
    options,
    { type: "userProfiles.AurotroneId.linksOf", input: { profileId } },
    { current: true },
  );
  return reply?.links ?? [];
}
