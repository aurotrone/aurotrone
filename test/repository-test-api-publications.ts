import path from "node:path";
import { normalizeModuleId } from "vite/module-runner";

const publications: Record<string, string | symbol> = {
  "extensions/google/vertex-adc.ts": Symbol.for("o.google.vertexAdcTestApi"),
  "src/agents/auth-profiles/mutation-lineage.ts": Symbol.for(
    "o.runtimeAuthSnapshotsTestApi",
  ),
  "src/agents/auth-profiles/usage.ts": Symbol.for("o.authProfileUsageTestApi"),
  "src/agents/bash-process-registry.ts": Symbol.for("o.bashProcessRegistryTestApi"),
  "src/agents/mcp-ui-resource.ts": Symbol.for("o.mcpUiResourceTestApi"),
  "src/agents/prepared-model-runtime.ts": Symbol.for("o.preparedModelRuntimeTestApi"),
  "src/agents/session-suspension.ts": Symbol.for("o.sessionSuspensionTestApi"),
  "src/agents/subagents/registry/subagent-registry.ts": Symbol.for(
    "o.subagentRegistryTestApi",
  ),
  "src/agents/workspace-legacy-state.ts": Symbol.for("o.workspaceLegacyStateTestApi"),
  "src/agents/worktrees/run-lease.ts": Symbol.for("o.worktreeRunLeaseTestApi"),
  "src/auto-reply/usage-bar/template.ts": Symbol.for("o.usageBarTemplateTestApi"),
  "src/cli/gateway-cli/run.ts": Symbol.for("o.gatewayRunTestApi"),
  "src/commands/doctor-auth-migration-receipts.ts": Symbol.for(
    "o.authProfileMigrationReceiptsTestApi",
  ),
  "src/commands/doctor/shared/codex-native-assets.ts": Symbol.for(
    "o.codexNativeAssetsTestApi",
  ),
  "src/commands/doctor/shared/codex-route-session-repair.ts": Symbol.for(
    "o.codexRouteSessionRepairTestApi",
  ),
  "src/cron/service/active-run-cancellation.ts": Symbol.for("o.activeCronTaskRunTestApi"),
  "src/cron/session-reaper.ts": Symbol.for("o.cronSessionReaperTestApi"),
  "src/flows/doctor-health-contributions.ts": Symbol.for(
    "o.doctorHealthContributionsTestApi",
  ),
  "src/infra/exec-approvals-sqlite.ts": Symbol.for("o.execApprovalsStoreTestApi"),
  "src/logging/diagnostic-run-activity.ts": Symbol.for("o.diagnosticRunActivityTestApi"),
  "src/logging/secret-redaction-registry.ts": Symbol.for("o.secretRedactionRegistryTestApi"),
  "src/node-host/plugin-node-host.ts": Symbol.for("o.nodeHostPluginTestApi"),
  "src/plugins/memory-runtime.ts": Symbol.for("o.memoryRuntimeTestApi"),
  "src/sessions/session-controller.stop.ts": Symbol.for("o.sessionControllerTestApi"),
  "src/sessions/session-controller.storage.ts": Symbol.for("o.sessionControllerTestApi"),
  "src/sessions/session-upstream-monitor.ts": Symbol.for("o.sessionUpstreamMonitorTestApi"),
  "src/skills/runtime/remote-skills.ts": Symbol.for("o.remoteNodeSkillsTestApi"),
  "src/talk/client-voice-session.ts": Symbol.for("o.clientVoiceSessionTestApi"),
};

export const repositoryTestApiPublications: ReadonlyMap<string, string | symbol> = new Map(
  Object.entries(publications).map(([source, key]) => [
    normalizeModuleId(path.resolve(import.meta.dirname, "..", source)),
    key,
  ]),
);
