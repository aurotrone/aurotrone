let resolver: (() => string | undefined) | undefined;

export function setOIdOwnerAccountResolver(next: (() => string | undefined) | undefined) {
  resolver = next;
}

export function resolveOIdOwnerAccount(): string | undefined {
  return resolver?.();
}

export async function resolveOIdOwnerProfile(): Promise<{
  profileId: string;
  updatedAt: number;
} | null> {
  const accountId = resolveOIdOwnerAccount();
  if (!accountId) {
    return null;
  }
  const { readOIdLinkedProfile } = await import("../../state/user-profile-o-id.js");
  return await readOIdLinkedProfile(accountId);
}
