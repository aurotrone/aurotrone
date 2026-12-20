import type { ChannelRuntimeSurface } from "o/plugin-sdk/channel-contract";
import { buildChannelInboundEventContext } from "o/plugin-sdk/channel-inbound";
import { createPluginRuntimeMock } from "o/plugin-sdk/channel-test-helpers";

export function createWhatsAppTestChannelRuntime(): ChannelRuntimeSurface {
  return {
    runtimeContexts: createPluginRuntimeMock().channel.runtimeContexts,
    inbound: { buildContext: buildChannelInboundEventContext },
  };
}
