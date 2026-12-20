import { expectDefined } from "@aurotrone/normalization-core";
import { expect, it, vi } from "vitest";
import type { OConfig } from "../config/types.o.js";
import { createPluginToolAllowlist } from "../plugins/tool-grant-allowlist.js";
import "./test-helpers/fast-bash-tools.js";
import "./test-helpers/fast-coding-tools.js";
import "./test-helpers/fast-o-tools.js";
import { createOCodingTools } from "./agent-tools.js";
import { prepareConversationCapabilityProfile } from "./conversation-capability-profile.js";
import { createOTools } from "./o-tools.js";

it("materializes additive runtime tools while preserving normal deny policy", async () => {
  const createOToolsMock = vi.mocked(createOTools);
  createOToolsMock.mockClear();
  const config: OConfig = { tools: { profile: "coding", deny: ["workboard_block"] } };

  createOCodingTools({
    config,
    conversationCapabilityProfile: await prepareConversationCapabilityProfile({
      config,
      runtimePluginToolGrant: {
        pluginId: "workboard",
        toolNames: ["workboard_heartbeat", "workboard_complete"],
      },
    }),
  });

  expect(createOToolsMock).toHaveBeenCalledTimes(1);
  const options = expectDefined(createOToolsMock.mock.lastCall?.[0], "tool options");
  expect(options.pluginToolAllowlist).not.toContain("workboard_heartbeat");
  expect(
    createPluginToolAllowlist(options.pluginToolAllowlist).allowsTool(
      "workboard",
      "workboard_heartbeat",
    ),
  ).toBe(true);
  expect(options).not.toHaveProperty("runtimePluginToolGrant");
  expect(options).toHaveProperty("runtimePluginToolOwnerId", "workboard");
  expect(options.pluginToolDenylist).toContain("workboard_block");
});
