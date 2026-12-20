import type { StoredAuro } from "./auro-store.js";

export type OIdAuroOriginResolver = () => string | undefined;

let resolver: OIdAuroOriginResolver | undefined;
let linkResolver: OIdAuroOriginResolver | undefined;

export function setOIdLinkOriginResolver(next: OIdAuroOriginResolver | undefined) {
  linkResolver = next;
}

export function setOIdAuroOriginResolver(
  next: OIdAuroOriginResolver | undefined,
): void {
  resolver = next;
}

export function auroOriginOfRecord(
  record:
    | (Pick<StoredAuro, "authority" | "client_trust"> & {
        binding: { body: { hostname: string } } | null;
      })
    | undefined,
): string | undefined {
  const trust = record?.client_trust;
  if (trust) {
    const binding = trust.publicBinding;
    const accepted = trust.delivery?.accepted;
    return !record?.authority &&
      !record?.binding &&
      binding &&
      accepted &&
      !trust.pendingReset &&
      !trust.delivery?.pending &&
      accepted.checkpoint.membershipRevision === trust.revision &&
      accepted.checkpoint.bindingDigest === trust.binding.bindingDigest &&
      accepted.route.bindingDigest === trust.binding.bindingDigest
      ? `https://${binding.hostname}`
      : undefined;
  }
  const hostname = record?.authority ? record.binding?.body.hostname : undefined;
  return hostname ? `https://${hostname}` : undefined;
}

function normalizedOrigin(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  try {
    const origin = new URL(value.trim()).origin;
    return origin === "null" ? undefined : origin.toLowerCase();
  } catch {
    return undefined;
  }
}

export function resolveOIdAuroOrigin(): string | undefined {
  return normalizedOrigin(resolver?.());
}

export function resolveOIdLinkOrigin(): string | undefined {
  return normalizedOrigin(linkResolver?.());
}

export function isOIdAuroOrigin(origin: string | undefined): boolean {
  const auro = resolveOIdAuroOrigin();
  return auro !== undefined && normalizedOrigin(origin) === auro;
}
