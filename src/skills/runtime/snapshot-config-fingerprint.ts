import { stableStringify } from "@aurotrone/normalization-core";
import { redactConfigObject } from "../../config/redact-snapshot.js";
import type { OConfig } from "../../config/types.o.js";
import { sha256Hex } from "../../infra/crypto-digest.js";

let configFingerprints = new WeakMap<OConfig, string>();

export function fingerprintSkillSnapshotConfig(config: OConfig): string {
  const cached = configFingerprints.get(config);
  if (cached) {
    return cached;
  }
  const fingerprint = sha256Hex(stableStringify(redactConfigObject(config)));
  configFingerprints.set(config, fingerprint);
  return fingerprint;
}

export function resetSkillSnapshotConfigFingerprintCache(): void {
  configFingerprints = new WeakMap();
}
