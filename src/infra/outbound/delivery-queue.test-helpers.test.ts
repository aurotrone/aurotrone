import fs from "node:fs";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import {
  isOStateDatabaseOpen,
  openOStateDatabase,
} from "../../state/o-state-db.js";
import { installDeliveryQueueTmpDirHooks } from "./delivery-queue.test-helpers.js";

describe("installDeliveryQueueTmpDirHooks", () => {
  let caseDir = "";

  afterEach(() => {
    expect(isOStateDatabaseOpen()).toBe(false);
  });

  afterAll(() => {
    expect(fs.existsSync(caseDir)).toBe(false);
  });

  describe("per-case cleanup", () => {
    const { tmpDir } = installDeliveryQueueTmpDirHooks();

    it("closes state per case and removes the directory after the suite", () => {
      caseDir = tmpDir();
      openOStateDatabase({ env: { ...process.env, AUROTRONE_STATE_DIR: caseDir } });
      expect(isOStateDatabaseOpen()).toBe(true);
      expect(fs.existsSync(caseDir)).toBe(true);
    });
  });
});
