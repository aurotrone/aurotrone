import type { EmbeddedRunAttemptParamsV3 } from "o/plugin-sdk/agent-harness-runtime";
import type { ToolGrantOptions } from "o/plugin-sdk/agent-harness-tool-runtime";

export type CodexRunAttemptParams = EmbeddedRunAttemptParamsV3 & ToolGrantOptions;
