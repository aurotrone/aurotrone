import { createPluginStateKeyedStoreForTests } from "o/plugin-sdk/plugin-state-test-runtime";
import { setRuntimeConfigSnapshot } from "o/plugin-sdk/runtime-config-snapshot";
import type { OTestState } from "o/plugin-sdk/test-state";

export async function setupMaintenance(state: OTestState, cdpUrl: string) {
  const remote = { driver: "existing-session" as const, cdpUrl };
  const config = { browser: { profiles: { remote } } };
  await state.writeConfig(config);
  setRuntimeConfigSnapshot(config);
  const { initializeBrowserSessionTabStore, getBrowserSessionTabStore } =
    await import("./src/browser/session-tab-store.js");
  initializeBrowserSessionTabStore({
    state: {
      openKeyedStore: (options) => createPluginStateKeyedStoreForTests("browser", options),
    },
  });
  return { config, store: getBrowserSessionTabStore() };
}
