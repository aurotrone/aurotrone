import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isMainThread } from "node:worker_threads";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as gatewayLockPayload from "../infra/gateway-lock-payload.js";
import {
  acquireStateDatabaseSchemaLease,
  assertStateDatabaseAccessAllowed,
} from "../infra/gateway-state-owner.js";
import { captureSqliteWorkerCreationPaths } from "../infra/sqlite-worker-broker-admission.js";
import { createSqliteWorkerOperationAdmission } from "../infra/sqlite-worker-operation-admission.js";
import { captureSqliteWorkerStateContext } from "../infra/sqlite-worker-state-context.js";
import { createOwnedWorkerTaskPool } from "../infra/worker-task-pool.js";
import { createOTestState } from "../test-utils/o-test-state.js";
import { closeOStateDatabaseAsync } from "./o-state-db-cache.js";
import { openOStateDatabase } from "./o-state-db.js";
import {
  resolveOStateSqlitePath,
  resolveQuarantineStorePath,
} from "./o-state-db.paths.js";
import { captureOStateWorkerContext } from "./o-state-worker-context.js";
import type {
  SummaryInput,
  SummaryResult,
  SummaryScenario,
} from "./o-state.worker.summary.test-support.js";

let state: Awaited<ReturnType<typeof createOTestState>>;
beforeEach(async () => {
  expect(isMainThread).toBe(true);
  state = await createOTestState({ prefix: "o-native-handles-", applyEnv: true });
});
afterEach(async () => {
  await closeOStateDatabaseAsync();
  await state.cleanup();
});

async function runSummary(scenario: SummaryScenario, signal: AbortSignal) {
  const databasePath = resolveOStateSqlitePath(state.env);
  if (scenario.kind === "promotion") {
    mkdirSync(path.dirname(databasePath), { recursive: true });
    writeFileSync(databasePath, "");
  } else {
    openOStateDatabase({ env: state.env });
    await closeOStateDatabaseAsync();
  }
  const context = captureOStateWorkerContext({ path: databasePath, env: state.env });
  const identity = context.admission.identity;
  const assertCurrent = () => {
    signal.throwIfAborted();
    context.admission.assertCurrent();
  };
  const admission = createSqliteWorkerOperationAdmission((_request, grant) => {
    assertCurrent();
    grant();
  });
  let schemaLease: ReturnType<typeof acquireStateDatabaseSchemaLease> | undefined;
  admission.bindDatabaseAuthority({
    databasePath: identity.canonicalPath,
    databaseIdentity: { databasePath, key: identity.key, birthtime: identity.birthtime },
    assertRequest: assertCurrent,
    assertAccess: () => assertStateDatabaseAccessAllowed(databasePath, { schemaLease }),
    acquireSchema: () => (schemaLease = acquireStateDatabaseSchemaLease(databasePath)),
    ...captureSqliteWorkerCreationPaths({
      companions: {
        primary: databasePath,
        paths: [resolveQuarantineStorePath(context.environment)],
      },
    }),
  });
  const pool = createOwnedWorkerTaskPool<SummaryInput, SummaryResult>({
    workerUrl: new URL("./o-state.worker.summary.test-support.ts", import.meta.url),
    maxWorkers: 1,
    idleTimeoutMs: 0,
  });
  try {
    const result = await pool.run(
      {
        scenario,
        context: captureSqliteWorkerStateContext(context),
        databasePath,
        identity: identity.key,
        port: admission.port,
      },
      { signal, transferList: (input) => [input.port] },
    );
    expect(result).toEqual({ completed: scenario, isMainThread: false });
  } finally {
    try {
      await pool.close();
    } finally {
      await admission.finish();
    }
  }
}

it.for(["kv", "health"] as const)(
  "retains a promoted KV actor's native handle when %s closes first",
  async (firstToClose, { signal }) => {
    await runSummary({ kind: "promotion", firstToClose }, signal);
  },
);

it.for(["config.health.patch", "diagnostic.register"] as const)(
  "retains %s writes from existing-only actors until last close and durably reopens",
  async (operation, { signal }) => {
    await runSummary({ kind: "existing", operation }, signal);
  },
);

it("creates and reopens worker state when the host cannot read its PID namespace", async ({
  signal,
}) => {
  const namespace = vi
    .spyOn(gatewayLockPayload, "readGatewayLockProcessNamespace")
    .mockReturnValue(null);
  try {
    await runSummary({ kind: "promotion", firstToClose: "kv" }, signal);
  } finally {
    namespace.mockRestore();
  }
});
