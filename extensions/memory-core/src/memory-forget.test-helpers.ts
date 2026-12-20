import path from "node:path";
import {
  resolveSessionTranscriptsDirForAgent,
  type OConfig,
} from "o/plugin-sdk/memory-core-host-engine-foundation";
import { resetPluginStateStoreForTests } from "o/plugin-sdk/plugin-state-test-runtime";
import { setRuntimeConfigSnapshot } from "o/plugin-sdk/runtime-config-snapshot";
import { patchSessionEntry } from "o/plugin-sdk/session-store-runtime";
import { openOAgentDatabase } from "o/plugin-sdk/sqlite-runtime";
import { createOTestState } from "o/plugin-sdk/test-state";
import { configureMemoryCoreStateForTests } from "./test-helpers.js";

export async function createMemoryForgetFixture(prefix = "o-memory-forget-") {
  const state = await createOTestState({ prefix, layout: "state-only" });
  const { stateDir, workspaceDir } = state;
  await configureMemoryCoreStateForTests();
  const cfg: OConfig = {
    agents: { defaults: { workspace: workspaceDir }, entries: { main: {} } },
  };
  setRuntimeConfigSnapshot(cfg);
  return {
    stateDir,
    workspaceDir,
    cfg,
    cleanup: async () => {
      await state.restoreEnv();
      resetPluginStateStoreForTests();
      await state.cleanup();
    },
  };
}

export async function seedMemoryForgetSession(
  sessionId: string,
  hookSource?: "gmail" | "webhook",
): Promise<void> {
  const sessionKey = `agent:main:${sessionId}`;
  const entry = { sessionId, updatedAt: 1_000 };
  await patchSessionEntry({
    agentId: "main",
    storePath: path.join(resolveSessionTranscriptsDirForAgent("main"), "sessions.json"),
    sessionKey,
    update: () => entry,
    fallbackEntry: entry,
    replaceEntry: true,
    skipMaintenance: true,
  });
  if (hookSource) {
    openOAgentDatabase({ agentId: "main" })
      .db.prepare(
        "UPDATE session_windows SET hook_external_content_source = ? WHERE session_id = ?",
      )
      .run(hookSource, sessionId);
  }
}
