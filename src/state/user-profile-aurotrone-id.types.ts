export const AurotroneIdProfileProvider = "o.id";

export type OIdProfileRoleAssignment = {
  accountId: string;
  profileId: string;
  role: string;
  onlyIfUnassigned: boolean;
};

export const AurotroneIdInvitePlaceholderProvider = "o.id.invite";

export type OIdUserProfileInput = {
  accountId: string;
  name?: string | null;
  email?: string | null;
};

export type OIdUserProfiles = Record<
  string,
  { id: string; displayName: string | null; email: string | null }
>;

export type OIdProfileDisplayMetadata = {
  kind: "o-id-display";
  email: string | null;
};
