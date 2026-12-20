import { expect, it } from "vitest";
import type { CodexDynamicToolFunctionSpec } from "./protocol.js";
import { createThreadRequestAttemptParams as createAttemptParams } from "./thread-lifecycle.test-fixtures.js";
import { buildDeveloperInstructions } from "./thread-prompt.js";

it("materializes the o_direct prompt inventory once with matching guidance", () => {
  const params = createAttemptParams({ provider: "openai" });
  params.sourceReplyDeliveryMode = "message_tool_only";
  let namespaceReads = 0;
  const yieldTool: CodexDynamicToolFunctionSpec = {
    type: "function",
    name: "sessions_yield",
    description: "End the current turn",
    inputSchema: { type: "object" },
  };
  const tools = [
    yieldTool,
    ...["zeta_tool", "message", "skill_workshop", "alpha_tool", "sessions_spawn"].map(
      (name): CodexDynamicToolFunctionSpec => ({
        type: "function",
        name,
        description: name,
        inputSchema: { type: "object" },
        deferLoading: ["zeta_tool", "skill_workshop", "alpha_tool"].includes(name),
      }),
    ),
  ];
  const instructions = buildDeveloperInstructions(params, {
    nativeCodeModeEnabled: true,
    dynamicTools: [
      yieldTool,
      {
        type: "namespace",
        name: "o_direct",
        description: "",
        get tools() {
          namespaceReads += 1;
          return tools;
        },
      },
    ],
  });
  expect(namespaceReads).toBe(1);
  expect(instructions).toContain(
    "o_direct.alpha_tool, o_direct.skill_workshop, o_direct.zeta_tool",
  );
  expect(instructions).toContain("`tool_search`");
});
