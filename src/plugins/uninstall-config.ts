import type { OConfig } from "../config/types.o.js";
import {
  mergePluginConfigUninstallActions,
  removePluginInstallOwnerFromConfig,
  removePluginRuntimePolicyFromConfig,
} from "./uninstall-package-config.js";
import type { PluginConfigUninstallActions } from "./uninstall-package-config.js";

export {
  isUninstallPathInsideOrEqual,
  resolveComparableUninstallPath,
  resolveUninstallChannelConfigKeys,
  type PluginConfigUninstallActions,
} from "./uninstall-package-config.js";

export function removePluginFromConfig(
  cfg: OConfig,
  pluginId: string,
  opts?: { channelIds?: string[] },
): { config: OConfig; actions: PluginConfigUninstallActions } {
  const hasInstallRecord = Object.hasOwn(cfg.plugins?.installs ?? {}, pluginId);
  const policy = removePluginRuntimePolicyFromConfig(cfg, pluginId, {
    ...(hasInstallRecord ? opts : { channelIds: [] }),
  });
  const owner = removePluginInstallOwnerFromConfig(policy.config, pluginId);
  return {
    config: owner.config,
    actions: mergePluginConfigUninstallActions(policy.actions, owner.actions),
  };
}
