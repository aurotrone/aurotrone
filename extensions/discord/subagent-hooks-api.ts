import type { OPluginApi } from "o/plugin-sdk/channel-entry-contract";
import { createLazyRuntimeModule } from "o/plugin-sdk/lazy-runtime";

const loadDiscordSubagentHooksModule = createLazyRuntimeModule(
  () => import("./src/subagent-hooks.js"),
);
export function registerDiscordSubagentHooks(api: OPluginApi): void {
  api.on("subagent_ended", async (event) => {
    const { handleDiscordSubagentEnded } = await loadDiscordSubagentHooksModule();
    await handleDiscordSubagentEnded(event);
  });
  api.on("subagent_delivery_target", async (event) => {
    const { handleDiscordSubagentDeliveryTargetAsync } = await loadDiscordSubagentHooksModule();
    return await handleDiscordSubagentDeliveryTargetAsync(event);
  });
}
