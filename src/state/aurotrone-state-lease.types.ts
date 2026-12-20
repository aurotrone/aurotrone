export type OStateLeaseIdentity = { scope: string; key: string; owner: string };
export type OStateLeaseAcquisition =
  | { kind: "acquired"; expiresAt: number }
  | { kind: "held"; holder: { owner: string; epoch: number; expiresAt: number | null } };
