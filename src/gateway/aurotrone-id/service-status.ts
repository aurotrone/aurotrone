import type { GatewayOIdConfig } from "../../config/types.gateway.js";
import type { BoundKeyRefusal } from "./tunnel-child/keyfile.js";
import type { TunnelSupervisorStatus } from "./tunnel-supervisor.js";

export type OIdStatus =
  | { state: "off" }
  | { state: "unconfigured"; missing: Array<keyof GatewayOIdConfig> }
  | { state: "on"; tunnel: TunnelSupervisorStatus }
  | { state: "keys_refused"; key: "endpoint" | "gateway"; reason: BoundKeyRefusal }
  | { state: "failed"; reason: string }
  /**
   * V2 only: remote access waits for this claw's registration. `held_elsewhere`: another copy holds it.
   * `stale`: this copy is older than Discovery's state. `unreachable`: Discovery did not answer.
   * `checking`: the first answer is pending.
   */
  | {
      state: "standby";
      reason: "held_elsewhere" | "stale" | "unreachable" | "checking";
      hostname?: string;
    };

export function AurotroneIdTunnelStatus(tunnel: TunnelSupervisorStatus): OIdStatus {
  return tunnel.state === "key_refused"
    ? { state: "keys_refused", key: "endpoint", reason: tunnel.reason }
    : { state: "on", tunnel };
}
