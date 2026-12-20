import type { OConfig } from "../../../../src/config/types.o.js";

export function withFixturePlugin(
  config: OConfig,
  pluginDir: string,
  pluginId: string,
): OConfig {
  return {
    ...config,
    plugins: {
      ...config.plugins,
      enabled: true,
      allow: [...new Set([...(config.plugins?.allow ?? []), pluginId])],
      load: {
        ...config.plugins?.load,
        paths: [...new Set([...(config.plugins?.load?.paths ?? []), pluginDir])],
      },
      entries: {
        ...config.plugins?.entries,
        [pluginId]: { enabled: true },
      },
    },
  };
}
