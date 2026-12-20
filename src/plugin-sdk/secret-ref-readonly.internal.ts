import type { OConfig } from "../config/config.js";
import { isBuiltInDefaultSecretProviderRef } from "../secrets/ref-contract.js";

export function canResolveEnvSecretRefInReadOnlyPath(params: {
  cfg?: OConfig;
  provider: string;
  id: string;
}): boolean {
  const providerConfig = params.cfg?.secrets?.providers?.[params.provider];
  if (providerConfig?.source === "env") {
    const allowlist = providerConfig.allowlist;
    return !allowlist || allowlist.includes(params.id);
  }
  return isBuiltInDefaultSecretProviderRef(params.cfg ?? {}, {
    source: "env",
    provider: params.provider,
    id: params.id,
  });
}
