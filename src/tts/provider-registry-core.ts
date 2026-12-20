import type { OConfig } from "../config/types.js";
import {
  buildCapabilityProviderIndex,
  normalizeCapabilityProviderId as normalizeSpeechProviderId,
} from "../plugins/provider-registry-shared.js";
import type { SpeechProviderPlugin } from "../plugins/types.js";
import type { SpeechProviderId } from "./tts-runtime-types.js";

export type SpeechProviderRegistryResolver = {
  getProvider: (providerId: string, cfg?: OConfig) => SpeechProviderPlugin | undefined;
  listProviders: (cfg?: OConfig) => SpeechProviderPlugin[];
};

export { normalizeSpeechProviderId };

export function compareSpeechProviderOrder(
  left: SpeechProviderPlugin,
  right: SpeechProviderPlugin,
): number {
  const leftOrder = left.autoSelectOrder ?? Number.MAX_SAFE_INTEGER;
  const rightOrder = right.autoSelectOrder ?? Number.MAX_SAFE_INTEGER;
  if (leftOrder !== rightOrder) {
    return leftOrder - rightOrder;
  }
  return left.id.localeCompare(right.id);
}

export function createSpeechProviderRegistry(resolver: SpeechProviderRegistryResolver) {
  const getProvider = (
    providerId: string | undefined,
    cfg?: OConfig,
  ): SpeechProviderPlugin | undefined => {
    const normalized = normalizeSpeechProviderId(providerId);
    if (!normalized) {
      return undefined;
    }
    return (
      resolver.getProvider(normalized, cfg) ??
      buildCapabilityProviderIndex(resolver.listProviders(cfg), "aliases").get(normalized)
    );
  };

  return {
    canonicalizeSpeechProviderId: (
      providerId: string | undefined,
      cfg?: OConfig,
    ): SpeechProviderId | undefined => {
      const normalized = normalizeSpeechProviderId(providerId);
      return normalized ? (getProvider(normalized, cfg)?.id ?? normalized) : undefined;
    },
    getSpeechProvider: getProvider,
    listSpeechProviders: (cfg?: OConfig): SpeechProviderPlugin[] => [
      ...buildCapabilityProviderIndex(resolver.listProviders(cfg), "canonical").values(),
    ],
  };
}
