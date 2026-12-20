import fs from "node:fs/promises";
import path from "node:path";
import type { OConfig } from "../../config/types.o.js";
import type { OTestState } from "../../test-utils/o-test-state.js";
import { makeAttemptResult } from "./run.overflow-compaction.fixture.js";
import {
  loadRunOverflowCompactionHarness,
  createOverflowRunParams,
  resetSharedRunIntegrationHarnessMocks,
  warmRunOverflowCompactionHarness,
  type TestRunEmbeddedAgent,
} from "./run.overflow-compaction.harness.js";
import { guardRunWorkspaceOwnership } from "./run.workspace-ownership.test-support.js";

const TEST_MODEL = { primary: "anthropic/test-model" };
let sharedRunEmbeddedAgent: Promise<TestRunEmbeddedAgent> | undefined;
let sharedSessionState: Promise<OTestState> | undefined;
let sessionSequence = 0;

export async function createFreshRunIntegrationState(label: string) {
  resetSharedRunIntegrationHarnessMocks();
  const { createOTestState } = await import("../../test-utils/o-test-state.js");
  const state = await createOTestState({ label });
  const { setRuntimeConfigSnapshot } = await import("../../config/runtime-snapshot.js");
  setRuntimeConfigSnapshot({ agents: { defaults: { model: TEST_MODEL } } });
  return state;
}

export function loadSharedRunIntegrationHarness(): Promise<TestRunEmbeddedAgent> {
  return (sharedRunEmbeddedAgent ??= (async () => {
    const { runEmbeddedAgent } = await loadRunOverflowCompactionHarness();
    const { withOTestState } = await import("../../test-utils/o-test-state.js");
    await withOTestState({ label: "shared-run-warmup" }, async (state) => {
      const config: OConfig = {
        agents: { defaults: { workspace: state.workspaceDir, model: TEST_MODEL } },
        session: { store: path.join(state.agentDir(), "o-agent.sqlite") },
      };
      const { setRuntimeConfigSnapshot } = await import("../../config/runtime-snapshot.js");
      setRuntimeConfigSnapshot(config);
      const guard = await guardRunWorkspaceOwnership(state);
      try {
        await warmRunOverflowCompactionHarness(runEmbeddedAgent, state, { config });
      } finally {
        guard.verifyAndRestore();
      }
    });
    return runEmbeddedAgent;
  })());
}

export async function cleanupSharedRunIntegrationSessions(): Promise<void> {
  await (await sharedSessionState)?.cleanup();
}

export async function createSharedRunIntegrationSession() {
  const { createOTestState } = await import("../../test-utils/o-test-state.js");
  const { captureEnv } = await import("../../test-utils/env.js");
  const { resetConfigRuntimeState, setRuntimeConfigSnapshot } =
    await import("../../config/runtime-snapshot.js");
  const { drainSessionStateForTest } = await import("../../test-utils/session-state-cleanup.js");
  const { loadSessionEntry, replaceSessionEntry } =
    await import("../../config/sessions/session-accessor.js");
  const { forgetActiveSessionForShutdown } =
    await import("../../gateway/active-sessions-shutdown-tracker.js");
  const state = await (sharedSessionState ??= createOTestState({
    label: "run-integration-sessions",
    applyEnv: false,
  }));
  const env = captureEnv(Object.keys(state.envVars));
  state.applyEnv();
  const caseId = ++sessionSequence;
  const sessionId = `test-session-${caseId}`;
  const sessionKey = `agent:main:test-key-${caseId}`;
  const workspaceDir = path.join(state.workspaceDir, `case-${caseId}`);
  const sessionTarget = {
    agentId: "main",
    sessionId,
    sessionKey,
    storePath: path.join(state.agentDir(), "o-agent.sqlite"),
  };
  const config: OConfig = {
    agents: { defaults: { workspace: workspaceDir, model: TEST_MODEL } },
    session: { store: sessionTarget.storePath },
  };
  setRuntimeConfigSnapshot(config);
  let cleanupPromise: Promise<void> | undefined;
  const cleanup = () =>
    (cleanupPromise ??= (async () => {
      await drainSessionStateForTest({ stateDir: state.stateDir, rootPath: state.root });
      forgetActiveSessionForShutdown(sessionId);
      const current = loadSessionEntry({ ...sessionTarget, readConsistency: "latest" });
      if (current) {
        forgetActiveSessionForShutdown(current.sessionId);
      }
      env.restore();
      resetConfigRuntimeState();
    })());
  try {
    await fs.mkdir(workspaceDir, { recursive: true });
    await replaceSessionEntry(sessionTarget, { sessionId, updatedAt: 1 });
    return {
      runParams: {
        ...createOverflowRunParams({ workspaceDir }),
        config,
        sessionId,
        sessionKey,
        runId: `run-integration-${caseId}`,
        sessionTarget,
      },
      makeAttemptResult: (overrides?: Parameters<typeof makeAttemptResult>[0]) =>
        makeAttemptResult({ sessionIdUsed: sessionId, ...overrides }),
      cleanup,
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}
