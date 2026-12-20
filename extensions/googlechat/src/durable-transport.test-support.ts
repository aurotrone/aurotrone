import type { sendDurableMessageBatch } from "o/plugin-sdk/channel-outbound";
import { withOTestState } from "o/plugin-sdk/test-state";

export async function withDurableGoogleChatTransport(
  label: string,
  run: (send: typeof sendDurableMessageBatch) => Promise<void>,
) {
  await withOTestState({ label, layout: "state-only" }, async () => {
    const [
      { sendDurableMessageBatch },
      { createTestRegistry, withPluginRuntimeRegistryScope },
      { googlechatPlugin },
    ] = await Promise.all([
      import("o/plugin-sdk/channel-outbound"),
      import("o/plugin-sdk/channel-test-helpers"),
      import("../api.js"),
    ]);
    await withPluginRuntimeRegistryScope(
      createTestRegistry([{ pluginId: "googlechat", plugin: googlechatPlugin, source: "test" }]),
      () => run(sendDurableMessageBatch),
    );
  });
}
