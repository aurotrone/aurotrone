import { freezeJsonSnapshot } from "../shared/immutable-data.js";
import { cloneConfigWithResolutionFacts } from "./resolution-facts.js";
import { runtimeConfigPublication } from "./runtime-config-publication.js";
import type { OConfig } from "./types.o.js";

type RuntimeConfigCapture = Readonly<{
  source: OConfig;
  origin: OConfig;
  runtimeOwned: boolean;
}>;

const captures = new WeakMap<OConfig, RuntimeConfigCapture>();

export function getRuntimeConfigCapture(
  config: OConfig | undefined,
): RuntimeConfigCapture | undefined {
  return config ? captures.get(config) : undefined;
}

const publishedSources = new WeakMap<OConfig, OConfig>();

export function recordPublishedRuntimeConfigSource(
  config: OConfig,
  source: OConfig,
): void {
  publishedSources.set(config, source);
}

export function getPublishedRuntimeConfigSource(
  config: OConfig | undefined,
): OConfig | undefined {
  return config ? publishedSources.get(config) : undefined;
}

export function captureRuntimeConfigWithSource(
  config: OConfig,
  source: OConfig,
  runtimeOwner = runtimeConfigPublication.current?.config,
): OConfig {
  const clone = (value: OConfig) =>
    freezeJsonSnapshot(cloneConfigWithResolutionFacts(value));
  const captured = clone(config);
  const capturedSource = source === config ? captured : clone(source);
  captures.set(captured, {
    source: capturedSource,
    origin: config,
    runtimeOwned: config === runtimeOwner,
  });
  if (capturedSource !== captured) {
    captures.set(capturedSource, {
      source: capturedSource,
      origin: source,
      runtimeOwned: source === runtimeOwner,
    });
  }
  return captured;
}

export type CapturedRuntimeConfigRead = { config: OConfig; env: NodeJS.ProcessEnv };
