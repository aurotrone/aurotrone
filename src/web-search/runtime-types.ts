import type { AuthProfileStore } from "../agents/auth-profiles/types.js";
import type { OConfig } from "../config/types.o.js";
import type { WebSearchProviderToolExecutionContext } from "../plugins/web-provider-types.js";
import type { RuntimeWebSearchMetadata } from "../secrets/runtime-web-tools.types.js";

export type RuntimeWebSearchConfig = NonNullable<
  NonNullable<OConfig["tools"]>["web"]
>["search"];

export type ResolveWebSearchDefinitionParams = {
  config?: OConfig;
  agentDir?: string;
  authStore?: AuthProfileStore;
  runtimeWebSearch?: RuntimeWebSearchMetadata;
  providerId?: string;
  preferInputConfig?: boolean;
};

export type RunWebSearchParams = ResolveWebSearchDefinitionParams & {
  sandboxed?: boolean;
  args: Record<string, unknown>;
  signal?: AbortSignal;
  assertCurrent?: () => void;
  modelSelection?: WebSearchProviderToolExecutionContext["modelSelection"];
};

export type RunWebSearchResult = {
  provider: string;
  result: Record<string, unknown>;
};
