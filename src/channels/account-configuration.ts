import type { OConfig } from "../config/types.o.js";
import { isRecord } from "../utils.js";
import type { AnyChannelPlugin as ChannelPlugin } from "./plugins/types.plugin.js";

export function resolveChannelAccountEnabled(params: {
  plugin: ChannelPlugin;
  account: unknown;
  cfg: OConfig;
}): boolean {
  if (params.plugin.config.isEnabled) {
    return params.plugin.config.isEnabled(params.account, params.cfg);
  }
  const enabled = isRecord(params.account) ? params.account.enabled : undefined;
  return enabled !== false;
}

export function readChannelAccountConfigured(params: {
  plugin: ChannelPlugin;
  account: unknown;
  cfg: OConfig;
}): boolean | Promise<boolean> {
  return (
    params.plugin.config.isConfigured?.(params.account, params.cfg) ??
    (isRecord(params.account) ? params.account.configured !== false : true)
  );
}
