import { isDeepStrictEqual } from "node:util";
import { sha256Base64Url } from "../infra/crypto-digest.js";
import { isDeeplyFrozenPlainData, isPlainData } from "../shared/immutable-data.js";
import { configPathAffectsReader, projectConfigReadDependencies } from "./read-dependencies.js";
import {
  cloneConfigWithResolutionFacts,
  serializeConfigResolutionFacts,
} from "./resolution-facts.js";
import { orderedRuntimeConfig, stableConfigStringify } from "./runtime-config-snapshot-match.js";
import type { OConfig } from "./types.o.js";

export type RuntimeConfigValueFact = {
  value: OConfig | null;
  fingerprint: string;
  facts: ReturnType<typeof serializeConfigResolutionFacts>;
};
const immutableConfigHashes = new WeakMap<OConfig, string>();

export function hashRuntimeConfigValue(value: OConfig): string {
  const immutable = isDeeplyFrozenPlainData(value);
  const cached = immutable ? immutableConfigHashes.get(value) : undefined;
  if (cached !== undefined) {
    return cached;
  }
  const fingerprint = sha256Base64Url(stableConfigStringify(orderedRuntimeConfig(value)));
  if (immutable) {
    immutableConfigHashes.set(value, fingerprint);
  }
  return fingerprint;
}

function sameRuntimeValues(left: OConfig, right: OConfig) {
  return isDeepStrictEqual(orderedRuntimeConfig(left), orderedRuntimeConfig(right));
}

export function prepareRuntimeConfigValueFact(
  config: OConfig,
  previous: RuntimeConfigValueFact | null,
): RuntimeConfigValueFact {
  const facts = serializeConfigResolutionFacts(config);
  if (isPlainData(config)) {
    if (previous?.value && sameRuntimeValues(previous.value, config)) {
      return isDeepStrictEqual(previous.facts, facts) ? previous : { ...previous, facts };
    }
    try {
      const value = cloneConfigWithResolutionFacts(config);
      return {
        value: isDeepStrictEqual(value, config) ? value : null,
        fingerprint: hashRuntimeConfigValue(config),
        facts,
      };
    } catch (error) {
      if (!(error instanceof Error && error.name === "DataCloneError")) {
        throw error;
      }
    }
  }
  return { value: null, fingerprint: hashRuntimeConfigValue(config), facts };
}

export function matchesRuntimeConfigValueFact(
  config: OConfig,
  fact: RuntimeConfigValueFact,
): boolean {
  return fact.value
    ? sameRuntimeValues(config, fact.value)
    : hashRuntimeConfigValue(config) === fact.fingerprint;
}

export function matchesRuntimeSourceConfigValueFact(
  config: OConfig,
  fact: RuntimeConfigValueFact,
): boolean {
  const project = ({ meta, ...values }: OConfig) => {
    const { lastTouchedVersion: _lastTouchedVersion, ...sourceMeta } = meta ?? {};
    return { ...values, meta: sourceMeta };
  };
  return (
    (matchesRuntimeConfigValueFact(config, fact) ||
      (fact.value !== null && sameRuntimeValues(project(config), project(fact.value)))) &&
    isDeepStrictEqual(serializeConfigResolutionFacts(config), fact.facts)
  );
}

export function hashModelConfig(config: OConfig, sourceConfig: OConfig): string {
  const project = (value: OConfig) => ({
    config: projectConfigReadDependencies(value, "metadata"),
    providerOrder: Object.keys(value.models?.providers ?? {}),
    facts: serializeConfigResolutionFacts(value, (path) =>
      configPathAffectsReader(path, "metadata"),
    ),
  });
  return sha256Base64Url(
    stableConfigStringify({ runtime: project(config), source: project(sourceConfig) }),
  );
}
