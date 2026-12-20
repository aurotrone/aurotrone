import type { OConfig } from "../config/types.o.js";
import { setPluginEnabledInConfig } from "./toggle-config.js";

const PLUGIN_PACKAGE_UNINSTALL_PLAN = Symbol.for("o.pluginPackageUninstallPlan");

type PluginPackageUninstallPlanMetadata = {
  runtimePluginIds: readonly string[];
  runtimeLoadPaths?: readonly string[];
};

export function recordPluginPackageUninstallPlan<T extends object>(
  params: T,
  metadata: PluginPackageUninstallPlanMetadata,
): T {
  Object.defineProperty(params, PLUGIN_PACKAGE_UNINSTALL_PLAN, {
    configurable: false,
    enumerable: true,
    value: metadata,
  });
  return params;
}

export function resolvePluginPackageUninstallPlan(
  params: object,
): PluginPackageUninstallPlanMetadata | undefined {
  return (params as { [PLUGIN_PACKAGE_UNINSTALL_PLAN]?: PluginPackageUninstallPlanMetadata })[
    PLUGIN_PACKAGE_UNINSTALL_PLAN
  ];
}

export function prepareConfigForDisabledPluginSet(
  config: OConfig,
  pluginIds: readonly string[],
  plannedUninstall?: OConfig,
): OConfig {
  let disabled = config;
  for (const entryId of new Set(pluginIds)) {
    disabled = setPluginEnabledInConfig(disabled, entryId, false, { updateChannelConfig: false });
  }
  const plugins = { ...disabled.plugins };
  if (plannedUninstall) {
    if (plannedUninstall.plugins?.load) {
      plugins.load = plannedUninstall.plugins.load;
    } else {
      delete plugins.load;
    }
  }
  return {
    ...disabled,
    plugins,
  };
}
