import type { AgentAcpBinding, AgentBinding, AgentRouteBinding } from "./types.agents.js";
import type { OConfig } from "./types.o.js";

export function isRouteBinding(binding: AgentBinding): binding is AgentRouteBinding {
  return binding.type !== "acp";
}

export function listConfiguredBindings(cfg: OConfig): AgentBinding[] {
  return Array.isArray(cfg.bindings) ? cfg.bindings : [];
}

export function listRouteBindings(cfg: OConfig): AgentRouteBinding[] {
  return listConfiguredBindings(cfg).filter(isRouteBinding);
}

export function listAcpBindings(cfg: OConfig): AgentAcpBinding[] {
  return listConfiguredBindings(cfg).filter((binding) => binding.type === "acp");
}
