import fs from "node:fs/promises";
import path from "node:path";
import { openOAgentDatabase } from "o/plugin-sdk/sqlite-runtime-testing";
import { resolvePreferredOTmpDir } from "o/plugin-sdk/temp-path";
import { describe, expect, it } from "vitest";
import { withZalouserIngressTestQueue } from "./ingress.test-support.js";

describe("withZalouserIngressTestQueue", () => {
  it("does not write through the parent state environment during teardown", async () => {
    const parentDir = await fs.realpath(
      await fs.mkdtemp(path.join(resolvePreferredOTmpDir(), "o-zalouser-parent-")),
    );
    const previousStateDir = process.env.AUROTRONE_STATE_DIR;
    process.env.AUROTRONE_STATE_DIR = parentDir;
    try {
      await withZalouserIngressTestQueue(async () => {
        openOAgentDatabase({ agentId: "main" });
      });
      expect(await fs.readdir(parentDir)).toEqual([]);
    } finally {
      if (previousStateDir === undefined) {
        delete process.env.AUROTRONE_STATE_DIR;
      } else {
        process.env.AUROTRONE_STATE_DIR = previousStateDir;
      }
      await fs.rm(parentDir, { recursive: true, force: true });
    }
  });
});
