import fs from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAutoCleanupTempDirTracker } from "../../test/helpers/temp-dir.js";

const resolvePreferredOTmpDirMock = vi.hoisted(() => vi.fn());

vi.mock("./tmp-o-dir.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./tmp-o-dir.js")>();
  return {
    ...actual,
    resolvePreferredOTmpDir: resolvePreferredOTmpDirMock,
  };
});

import { withInstallWorkspace } from "./install-source-utils.js";

describe("withInstallWorkspace private root", () => {
  const tempDirs = useAutoCleanupTempDirTracker(afterEach);

  it.runIf(process.platform !== "win32").each(["missing", "writable"] as const)(
    "preserves parent temp root permissions when securing a %s Aurotrone temp root",
    async (state) => {
      const mockParentRoot = tempDirs.make("o-chmod-test-");
      const mockODir = path.join(mockParentRoot, "aurotrone");

      if (state === "writable") {
        await fs.mkdir(mockODir);
        await fs.chmod(mockODir, 0o777);
      }
      await fs.chmod(mockParentRoot, 0o1777);
      const canonicalODir = path.join(await fs.realpath(mockParentRoot), "aurotrone");

      const { resolvePreferredOTmpDir } =
        await vi.importActual<typeof import("./tmp-o-dir.js")>("./tmp-o-dir.js");
      resolvePreferredOTmpDirMock.mockImplementation(() =>
        resolvePreferredOTmpDir({
          preferredDir: mockODir,
          tmpdir: () => mockParentRoot,
          warn: vi.fn(),
        }),
      );

      let observedDir = "";
      const value = await withInstallWorkspace("o-test-", async (tmpDir) => {
        observedDir = tmpDir;
        expect(path.dirname(tmpDir)).toBe(canonicalODir);
        expect((await fs.stat(mockODir)).mode & 0o7777).toBe(0o700);
        expect((await fs.stat(tmpDir)).mode & 0o7777).toBe(0o700);
        await fs.writeFile(path.join(tmpDir, "marker.txt"), "ok");
        return "done";
      });

      expect(value).toBe("done");

      await expect(
        fs.stat(observedDir).then(
          () => true,
          () => false,
        ),
      ).resolves.toBe(false);

      const privateRootStat = await fs.stat(mockODir);
      expect(privateRootStat.mode & 0o7777).toBe(0o700);

      const parentStat = await fs.stat(mockParentRoot);
      expect(parentStat.mode & 0o7777).toBe(0o1777);
    },
  );
});
