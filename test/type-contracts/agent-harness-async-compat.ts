import type {
  createOCodingTools,
  createOCodingToolsAsync,
} from "o/plugin-sdk/agent-harness";
import type {
  AgentHarnessAttemptParamsV2,
  AnyAgentTool,
  EmbeddedForegroundPromptContext,
} from "o/plugin-sdk/agent-harness-runtime";
import { expectTypeOf } from "vitest";

type Host = AgentHarnessAttemptParamsV2["hostCapabilities"];
type SyncHostFactory = NonNullable<Host["createToolSurface"]>;
type AsyncHostFactory = NonNullable<Host["createToolSurfaceAsync"]>;
type PublicOptions = NonNullable<Parameters<typeof createOCodingTools>[0]>;
type ReleasedHostFactory = (
  options: Omit<PublicOptions, "operationalRunInstance">,
  bindingOptions?: Readonly<{ cwd?: string }>,
) => AnyAgentTool[];
expectTypeOf<SyncHostFactory>().toExtend<ReleasedHostFactory>();
expectTypeOf<ReleasedHostFactory>().toExtend<SyncHostFactory>();
expectTypeOf<Parameters<AsyncHostFactory>>().toEqualTypeOf<Parameters<SyncHostFactory>>();
expectTypeOf<ReturnType<AsyncHostFactory>>().toEqualTypeOf<Promise<AnyAgentTool[]>>();
expectTypeOf<ReturnType<typeof createOCodingTools>>().toEqualTypeOf<AnyAgentTool[]>();
expectTypeOf<Parameters<typeof createOCodingToolsAsync>>().toEqualTypeOf<
  Parameters<typeof createOCodingTools>
>();
expectTypeOf<ReturnType<typeof createOCodingToolsAsync>>().toEqualTypeOf<
  Promise<AnyAgentTool[]>
>();
expectTypeOf<EmbeddedForegroundPromptContext["toolsAllow"]>().toEqualTypeOf<string[] | undefined>();
