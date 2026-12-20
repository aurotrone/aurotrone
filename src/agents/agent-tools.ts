import { warnPluginSdkDeprecation } from "../plugins/sdk-deprecation.js";
import { assembleOCodingTools } from "./agent-tools.assembly.js";
import type { PluginCodingToolsOptions } from "./agent-tools.options.js";
import { prepareCodingToolAssembly } from "./agent-tools.preparation-sync.js";
import type { AnyAgentTool } from "./agent-tools.types.js";
import { resolveSessionToolListingClientCaps } from "./o-tools.client-caps.js";
import { withLegacySessionCapabilityRead } from "./subagents/spawn/subagent-session-store-legacy.js";

export {
  createOCodingToolsAsync,
  createOCodingToolsInternalAsync,
} from "./agent-tools.async.js";

/** @deprecated Use createOCodingToolsInternalAsync for runtime construction. */
export function createOCodingToolsInternal(
  ...args: Parameters<typeof assembleOCodingTools>
): AnyAgentTool[] {
  return withLegacySessionCapabilityRead(() => {
    const [options, ...rest] = args;
    const listingClientCaps =
      options?.listingClientCaps ?? resolveSessionToolListingClientCaps(options ?? {});
    return prepareCodingToolAssembly(
      assembleOCodingTools({ ...options, listingClientCaps }, ...rest),
    );
  });
}

/** @deprecated Use createOCodingToolsAsync to prepare policy through the worker. Supported through 2026-12-31. Removal in the first January 2027 stable release. */
export function createOCodingTools(options?: PluginCodingToolsOptions): AnyAgentTool[] {
  warnPluginSdkDeprecation({
    family: "tool-surface",
    method: "createOCodingTools",
    replacement: "await createOCodingToolsAsync()",
  });
  return createOCodingToolsInternal({
    ...options,
    unverifiedExecutionPolicy: true,
    readDelegationConfig: undefined,
    sessionEventSteerEligible: undefined,
    sessionEventSteerNarrowed: undefined,
  });
}
