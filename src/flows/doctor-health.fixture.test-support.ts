import fs from "node:fs";
import path from "node:path";
import { afterEach, aroundEach, beforeAll, beforeEach, vi } from "vitest";
import { openNodeSqliteDatabase } from "../infra/node-sqlite.js";
import { withSqliteReadOnlyWorkerScope } from "../infra/sqlite-readonly-worker.js";
import {
  closeOAgentDatabaseByPathAsync,
  openOAgentDatabase,
  resolveOAgentSqlitePath,
} from "../state/o-agent-db.js";
import { removeCanonicalValidationFromHistoricalAgentFixture } from "../state/o-agent-db.test-support.js";
import { seedOAgentSchemaV21 } from "../state/o-agent-schema-v21.test-support.js";
import {
  closeOStateDatabaseByPathAsync,
  openOStateDatabase,
} from "../state/o-state-db.js";
import { resolveOStateSqlitePath } from "../state/o-state-db.paths.js";
import { captureFullEnv } from "../test-utils/env.js";
import { withOTestState } from "../test-utils/o-test-state.js";
import { mocks } from "./doctor-health.test-support.js";

export function useDoctorHealthFixture(currentAgentIds: readonly string[] = []) {
  let sharedStateTemplate: Buffer;
  let environment: ReturnType<typeof captureFullEnv>;
  const currentAgentTemplates = new Map<string, Buffer>();

  function materializeCurrentAgentDatabases(env: NodeJS.ProcessEnv) {
    for (const [agentId, bytes] of currentAgentTemplates) {
      const databasePath = resolveOAgentSqlitePath({ agentId, env });
      fs.mkdirSync(path.dirname(databasePath), { recursive: true });
      fs.writeFileSync(databasePath, bytes, { flag: "wx" });
    }
  }

  function materializeSharedStateDatabase(env: NodeJS.ProcessEnv) {
    const databasePath = resolveOStateSqlitePath(env);
    if (!fs.existsSync(databasePath)) {
      fs.mkdirSync(path.dirname(databasePath), { recursive: true });
      fs.writeFileSync(databasePath, sharedStateTemplate, { flag: "wx" });
    }
  }

  function openHistoricalAgentDatabase(options: {
    agentId: string;
    env: NodeJS.ProcessEnv;
    path?: string;
  }) {
    materializeSharedStateDatabase(options.env);
    openOStateDatabase({ env: options.env });
    const databasePath = resolveOAgentSqlitePath(options);
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
    const db = openNodeSqliteDatabase(databasePath);
    seedOAgentSchemaV21(db, options.agentId);
    removeCanonicalValidationFromHistoricalAgentFixture(db);
    db.exec(
      "DROP TABLE session_participants; PRAGMA user_version = 17; UPDATE schema_meta SET schema_version = 17;",
    );
    return { db, path: databasePath };
  }

  aroundEach((runTest) => withSqliteReadOnlyWorkerScope(runTest));
  afterEach(() => {
    vi.unstubAllEnvs();
    environment.restore();
  });

  beforeAll(async () => {
    await withOTestState({ scenario: "minimal" }, async (state) => {
      mocks.runtimeTmpDir.mockReturnValue(state.path("runtime"));
      const database = openOStateDatabase({ env: state.env });
      await closeOStateDatabaseByPathAsync(database.path);
      sharedStateTemplate = fs.readFileSync(database.path);
      for (const agentId of currentAgentIds) {
        const agent = openOAgentDatabase({ agentId, env: state.env });
        await closeOAgentDatabaseByPathAsync(agent.path, agentId);
        currentAgentTemplates.set(agentId, fs.readFileSync(agent.path));
      }
    });
  });

  beforeEach(() => {
    environment = captureFullEnv();
    vi.stubEnv("AUROTRONE_SERVICE_REPAIR_POLICY", undefined);
    mocks.config.mockReturnValue({});
    mocks.packageRoot.mockReturnValue(undefined);
    mocks.service.mockReset();
    mocks.probePortUsage.mockReset().mockResolvedValue("free");
    mocks.restartedHealthy = true;
    mocks.emulateNativeInstall = true;
    mocks.servicePlatform = undefined;
    mocks.taskDefinitelyStopped.mockReset().mockReturnValue(true);
    mocks.startupFallbackRuntime.mockReset().mockResolvedValue(null);
    mocks.outro.mockClear();
    mocks.lint.mockReset().mockResolvedValue(0);
    mocks.runContributions.mockReset().mockResolvedValue(undefined);
    mocks.writeUpdatePostInstallDoctorResult.mockClear();
  });

  return {
    materializeSharedStateDatabase,
    materializeCurrentAgentDatabases,
    openHistoricalAgentDatabase,
  };
}
