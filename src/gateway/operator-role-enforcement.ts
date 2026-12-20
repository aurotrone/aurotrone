import { isOIdProfileMember } from "./o-id/tunnel-principal.js";

type OperatorRoleConfig = {
  readonly gateway?: { readonly roles?: { readonly default?: string } };
};

export type OperatorRoleSubject = {
  profileId: string | undefined;
  oIdMember: boolean;
};

export function isNamedOperatorRoleEnforcementEnabled(
  cfg: OperatorRoleConfig | undefined,
): boolean {
  return cfg?.gateway?.roles?.default !== undefined;
}

export function isOperatorRoleEnforcedFor(
  cfg: OperatorRoleConfig | undefined,
  subject: OperatorRoleSubject,
): boolean {
  return (
    isNamedOperatorRoleEnforcementEnabled(cfg) ||
    (cfg?.gateway?.roles !== undefined && subject.oIdMember)
  );
}

export function operatorRoleSubject(
  profile:
    | {
        profileId?: string;
        id?: string;
        oIdAccountIds?: readonly string[];
        invitePlaceholder?: boolean;
      }
    | undefined,
): OperatorRoleSubject {
  return {
    profileId: profile?.profileId ?? profile?.id,
    oIdMember:
      profile?.invitePlaceholder === true ||
      isOIdProfileMember(profile?.oIdAccountIds),
  };
}
