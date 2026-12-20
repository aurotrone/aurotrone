import type { StreamFn } from "o/plugin-sdk/agent-core";
import type { ProviderWrapStreamFnContext } from "o/plugin-sdk/plugin-entry";
import { buildProviderStreamFamilyHooks } from "o/plugin-sdk/provider-stream-family";

const responses = buildProviderStreamFamilyHooks("opencode-responses");

export function wrapOpencodeProviderStream(ctx: ProviderWrapStreamFnContext): StreamFn {
  return responses.wrapStreamFn!(ctx)!;
}
