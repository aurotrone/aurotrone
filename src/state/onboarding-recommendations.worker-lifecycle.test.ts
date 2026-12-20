import fs from "node:fs";
import path from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { useAutoCleanupTempDirTracker } from "../../test/helpers/temp-dir.js";
import { createMockStateReadSource } from "./o-state-read-mock.test-support.js";
import type { OStateReadOutcome } from "./o-state-read.types.js";

const mocks = vi.hoisted(() => {
  const writableClosed = new Error("Writable SQLite actor admission is closed");
  return {
    writableClosed,
    write: vi.fn(async () => {
      throw writableClosed;
    }),
    read: vi.fn<() => Promise<OStateReadOutcome>>(),
    close: vi.fn(async () => undefined),
  };
});
vi.mock("./o-state-worker-store.js", () => ({
  executeOStateWorker: mocks.write,
  runOStateWorkerOperation: mocks.write,
}));
vi.mock("./o-state-read-worker.js", () => ({
  captureOStateReadSource: () =>
    createMockStateReadSource({
      read: mocks.read,
      close: mocks.close,
    }),
}));

import { createOnboardingRecommendationsStore } from "./onboarding-recommendations.js";
import { closeOStateDatabaseAsync } from "./o-state-db.js";

const tempDirs = useAutoCleanupTempDirTracker((cleanup) =>
  afterEach(async () => {
    await closeOStateDatabaseAsync();
    cleanup();
  }),
);

it("reads independently while writable actor admission is closed", async () => {
  const root = tempDirs.make("onboarding-read-lifecycle-");
  const pathname = path.join(root, "state.sqlite");
  fs.writeFileSync(pathname, "synthetic reader source");
  const record = {
    inventoryHash: "synthetic-inventory",
    matches: [],
    offeredAt: 1,
    acceptedAt: null,
    updatedAt: 1,
  };
  mocks.read.mockResolvedValue({
    value: { ok: true, type: "onboardingRecommendations.read", sourceAdmitted: true, record },
  });
  const store = createOnboardingRecommendationsStore({
    workspaceDir: root,
    database: { path: pathname, env: { AUROTRONE_STATE_DIR: root } },
  });

  await expect(store.clear()).rejects.toBe(mocks.writableClosed);
  await expect(store.read()).resolves.toEqual(record);

  expect(mocks.write).toHaveBeenCalledOnce();
  expect(mocks.read).toHaveBeenCalledOnce();
  expect(mocks.close).toHaveBeenCalledOnce();
  expect(fs.readFileSync(pathname, "utf8")).toBe("synthetic reader source");
});
