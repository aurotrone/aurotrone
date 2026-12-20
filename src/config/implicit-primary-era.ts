import { isRecord } from "@aurotrone/normalization-core/record-coerce";
import { listAgentIds } from "../agents/agent-roster.js";
import { resolveAgentConfig } from "../agents/agent-scope-config.js";
import { resolveAgentModelPrimaryValue } from "./model-input.js";
import type { OConfig } from "./types.o.js";
import { compareOVersions } from "./version.js";

const LAST_IMPLICIT_PRIMARY_RELEASE = "2026.11.6";

export function isImplicitPrimaryEraConfig(
  cfg: OConfig | undefined,
  unstampedVersion?: string | null,
): boolean {
  const touched = cfg?.meta?.lastTouchedVersion ?? unstampedVersion;
  return (
    touched === undefined ||
    (touched !== null &&
      (compareOVersions(touched, LAST_IMPLICIT_PRIMARY_RELEASE) ?? 1) <= 0)
  );
}

function hasAgentWithoutPrimary(cfg: OConfig): boolean {
  if (resolveAgentModelPrimaryValue(cfg.agents?.defaults?.model)) {
    return false;
  }
  return listAgentIds(cfg).some(
    (agentId) => !resolveAgentModelPrimaryValue(resolveAgentConfig(cfg, agentId)?.model),
  );
}

export function resolveConfigWriteTouchedVersion(
  cfg: OConfig,
  previousRaw: unknown,
  version: string,
): string | undefined {
  if (!isRecord(previousRaw) || !hasAgentWithoutPrimary(cfg)) {
    return version;
  }
  const meta = isRecord(previousRaw.meta) ? previousRaw.meta : undefined;
  const previous =
    typeof meta?.lastTouchedVersion === "string" ? meta.lastTouchedVersion : undefined;
  if (cfg.meta?.lastTouchedVersion === version && previous !== version) {
    return version;
  }
  const newerRelease = (compareOVersions(version, LAST_IMPLICIT_PRIMARY_RELEASE) ?? 1) > 0;
  if (!newerRelease || !isImplicitPrimaryEraConfig({ meta: { lastTouchedVersion: previous } })) {
    return version;
  }
  return previous;
}
