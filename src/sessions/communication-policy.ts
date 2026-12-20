import type {
  EffectiveSessionCommunicationPolicy,
  SessionCommunicationPolicy,
} from "../../packages/gateway-protocol/src/session-communication.js";
import type { OConfig } from "../config/types.o.js";

export type {
  EffectiveSessionCommunicationPolicy,
  SessionCommunicationPolicy,
} from "../../packages/gateway-protocol/src/session-communication.js";

export function resolveSessionCommunicationPolicy(params: {
  config: Pick<OConfig, "session">;
  entry?: { communication?: SessionCommunicationPolicy };
}): EffectiveSessionCommunicationPolicy {
  const defaults = params.config.session?.communication;
  return {
    send: params.entry?.communication?.send ?? defaults?.send ?? "always",
    receive: params.entry?.communication?.receive ?? defaults?.receive ?? "always",
  };
}
