import { normalizeAgentId } from "@aurotrone/normalization-core/agent-id";
import { listAgentIds } from "../../agents/agent-roster.js";
import { classifySessionKeyShape } from "../../routing/session-key.js";
import type { OConfig } from "../types.o.js";
import {
  isPerAgentSessionStoreConfig,
  isSameFixedSessionStoreConfig,
} from "./session-store-config.js";

export type PersistedSessionStoreOwner =
  | { kind: "none" }
  | { kind: "configured"; agentId: string }
  | { kind: "retired"; agentId: string };

export function resolvePersistedSessionStoreOwner(
  config: OConfig,
): PersistedSessionStoreOwner {
  if (isPerAgentSessionStoreConfig(config.session?.store)) {
    return { kind: "none" };
  }
  const persistedAgentId = config.agents?.defaults?.sessionStore?.agentId?.trim();
  if (!persistedAgentId) {
    return { kind: "none" };
  }
  const agentId = normalizeAgentId(persistedAgentId);
  return listAgentIds(config).some(
    (configuredAgentId) => normalizeAgentId(configuredAgentId) === agentId,
  )
    ? { kind: "configured", agentId }
    : { kind: "retired", agentId };
}

export function resolvePersistedSessionStoreOwnerForKey(
  config: OConfig,
  sessionKey: string | undefined,
): PersistedSessionStoreOwner {
  return classifySessionKeyShape(sessionKey) === "legacy_or_alias"
    ? resolvePersistedSessionStoreOwner(config)
    : { kind: "none" };
}

export function resolvePersistedSessionStoreOwnerForTarget(params: {
  config: OConfig;
  sessionKey: string | undefined;
  storePath?: string;
  env?: NodeJS.ProcessEnv;
}): PersistedSessionStoreOwner {
  const owner = resolvePersistedSessionStoreOwnerForKey(params.config, params.sessionKey);
  if (owner.kind === "none" || !params.storePath) {
    return owner;
  }
  return isSameFixedSessionStoreConfig(
    params.config.session?.store,
    params.storePath,
    params.env ?? process.env,
  )
    ? owner
    : { kind: "none" };
}
