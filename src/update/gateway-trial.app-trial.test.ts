import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import * as updateWrites from "../infra/update-run-write.async.js";
import {
  closeOStateDatabaseAsync,
  closeOStateDatabaseForTest,
  openOStateDatabase,
} from "../state/o-state-db.js";
import { VERSION } from "../version.js";
import { announceReady } from "./gateway-trial.js";
import { readTrial, writeTrial, type Trial } from "./store.js";

let state: string | undefined;

afterEach(async () => {
  await closeOStateDatabaseAsync();
  closeOStateDatabaseForTest();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  if (state) {
    await fs.rm(state, { recursive: true, force: true });
  }
});

it("settles an app-published trial that has no update run", async () => {
  state = await fs.mkdtemp(path.join(os.tmpdir(), "o-app-trial-"));
  vi.stubEnv("AUROTRONE_STATE_DIR", state);
  vi.stubEnv("AUROTRONE_LAUNCHER_IPC", "");
  openOStateDatabase({ env: process.env });
  const recordVerification = vi.spyOn(updateWrites, "recordUpdateRunVerificationAsync");
  const trial: Trial = {
    v: 2,
    runId: "app-run",
    phase: "committed",
    target: "../runtime/new/lib/node_modules/o",
    previous: "../runtime/old/lib/node_modules/o",
    version: VERSION,
    attempts: 1,
    createdAt: Date.now(),
    outcome: { status: "succeeded", at: Date.now() },
  };
  await writeTrial(trial);
  await expect(announceReady(null)).resolves.toBeUndefined();
  expect(recordVerification).not.toHaveBeenCalled();
  expect(await readTrial()).toEqual(trial);
});
