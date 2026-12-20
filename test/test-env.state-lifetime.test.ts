import { execFileSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { listORegisteredAgentDatabases } from "../src/state/o-agent-db-registry-listing.js";
import { closeOStateDatabaseByPath } from "../src/state/o-state-db-cache.js";
import { openOStateDatabase } from "../src/state/o-state-db.js";
import { resolveOStateSqlitePath } from "../src/state/o-state-db.paths.js";
import { captureFullEnv, setTestEnvValue, withPathResolutionEnv } from "../src/test-utils/env.js";
import { cleanupTempDirs, makeTempDir } from "./helpers/temp-dir.js";
import { installTestEnv } from "./test-env.js";

const require = createRequire(import.meta.url);
const pathsModule = path.resolve(import.meta.dirname, "../src/state/o-state-db.paths.ts");
const tempDirs = new Set<string>();
const cleanups: Array<() => void> = [];
let sandbox: string;
const homeScope = () => [process.env.HOME, process.env.AUROTRONE_TEST_HOME];

async function installOwnedEnv() {
  const testEnv = await installTestEnv({ mode: "hermetic" });
  const databasePath = resolveOStateSqlitePath();
  cleanups.push(() => {
    closeOStateDatabaseByPath(databasePath);
    testEnv.cleanup();
  });
  return { ...testEnv, databasePath };
}

beforeEach(() => {
  const snapshot = captureFullEnv();
  cleanups.push(() => snapshot.restore());
  sandbox = makeTempDir(tempDirs, "o-test-state-lifetime-");
  vi.spyOn(os, "tmpdir").mockReturnValue(sandbox);
  setTestEnvValue("VITEST_WORKER_ID", "7");
});

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
  vi.restoreAllMocks();
  cleanupTempDirs(tempDirs);
});

it("does not reuse a legacy database in a recycled PID namespace", async () => {
  const legacyPath = path.join(
    sandbox,
    `o-test-state/${process.pid}-7/state/o.sqlite`,
  );
  fs.mkdirSync(path.dirname(legacyPath), { recursive: true });
  const legacy = new DatabaseSync(legacyPath);
  legacy.exec("PRAGMA user_version = 9; CREATE TABLE agent_databases (agent_id TEXT PRIMARY KEY)");
  legacy.close();
  const legacyBytes = fs.readFileSync(legacyPath);
  const testEnv = await installOwnedEnv();
  expect(listORegisteredAgentDatabases()).toEqual([]);
  const database = openOStateDatabase();
  expect(database.path).toBe(path.join(testEnv.tempHome, ".o", "state", "o.sqlite"));

  cleanups.pop()?.();
  expect(fs.existsSync(testEnv.tempHome)).toBe(false);
  expect(fs.existsSync(database.path)).toBe(false);
  expect(fs.readFileSync(legacyPath)).toEqual(legacyBytes);
});

it("owns distinct nested and subsequent generations and restores the caller's state", async () => {
  const callerState = path.join(sandbox, "caller-state");
  fs.mkdirSync(callerState);
  fs.writeFileSync(path.join(callerState, "keep"), "caller-owned");
  setTestEnvValue("AUROTRONE_STATE_DIR", callerState);
  const callerHome = homeScope();
  const outer = await installOwnedEnv();
  const outerDatabase = openOStateDatabase();
  expect(resolveOStateSqlitePath()).toBe(outer.databasePath);
  expect(openOStateDatabase()).toBe(outerDatabase);
  const nestedHome = makeTempDir(tempDirs, "nested-home-", sandbox);
  withPathResolutionEnv(nestedHome, {}, () => {
    expect(resolveOStateSqlitePath()).toBe(
      path.join(nestedHome, ".o", "state", "o.sqlite"),
    );
  });
  expect(resolveOStateSqlitePath()).toBe(outer.databasePath);

  const inner = await installOwnedEnv();
  expect(inner.databasePath).not.toBe(outer.databasePath);
  expect(openOStateDatabase().path).toBe(inner.databasePath);
  cleanups.pop()?.();
  expect(fs.existsSync(inner.tempHome)).toBe(false);
  expect(fs.existsSync(inner.databasePath)).toBe(false);
  expect(homeScope()).toEqual([outer.tempHome, outer.tempHome]);
  expect(openOStateDatabase()).toBe(outerDatabase);

  cleanups.pop()?.();
  expect(fs.existsSync(outer.databasePath)).toBe(false);
  expect(homeScope()).toEqual(callerHome);
  expect(process.env.AUROTRONE_STATE_DIR).toBe(callerState);
  const next = await installOwnedEnv();
  expect([outer.databasePath, inner.databasePath]).not.toContain(next.databasePath);
  expect(fs.readFileSync(path.join(callerState, "keep"), "utf8")).toBe("caller-owned");
});

it("shares the owned path across module reloads, inherited workers, and subprocesses", async () => {
  const testEnv = await installOwnedEnv();
  const freshPaths = await vi.importActual<
    typeof import("../src/state/o-state-db.paths.js")
  >("../src/state/o-state-db.paths.js?lifetime");
  expect(freshPaths.resolveOStateSqlitePath()).toBe(testEnv.databasePath);
  const source = `
      import { resolveOStateSqlitePath } from ${JSON.stringify(pathToFileURL(pathsModule).href)};
      process.stdout.write(resolveOStateSqlitePath());
    `;
  const childPath = execFileSync(
    process.execPath,
    ["--import", "tsx", "--input-type=module", "-e", source],
    { env: { ...process.env }, encoding: "utf8" },
  );
  expect(childPath).toBe(testEnv.databasePath);

  const worker = new Worker(
    `require(${JSON.stringify(require.resolve("tsx/cjs"))});
       const { parentPort } = require("node:worker_threads");
       const { resolveOStateSqlitePath } = require(${JSON.stringify(pathsModule)});
       parentPort.postMessage(resolveOStateSqlitePath());`,
    { eval: true, execArgv: [], env: { ...process.env, VITEST_WORKER_ID: "8" } },
  );
  try {
    expect(await once(worker, "message")).toEqual([testEnv.databasePath]);
  } finally {
    await worker.terminate();
  }
});
