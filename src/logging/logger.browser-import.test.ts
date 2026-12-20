import { importFreshModule } from "o/plugin-sdk/test-fixtures";
import { afterEach, describe, expect, it, vi } from "vitest";

type LoggerModule = typeof import("./logger.js");

const originalGetBuiltinModule = (
  process as NodeJS.Process & { getBuiltinModule?: (id: string) => unknown }
).getBuiltinModule;

async function importLoggerWithMockedTempResolver(params?: {
  nodeFsAvailable?: boolean;
  resolvePreferredOTmpDir?: ReturnType<typeof vi.fn>;
}): Promise<{
  module: LoggerModule;
  resolvePreferredOTmpDir: ReturnType<typeof vi.fn>;
}> {
  vi.resetModules();
  const resolvePreferredOTmpDir =
    params?.resolvePreferredOTmpDir ??
    vi.fn(() => {
      throw new Error("resolvePreferredOTmpDir should not run during browser-safe import");
    });

  vi.doMock("../infra/tmp-o-dir.js", async () => {
    const actual = await vi.importActual<typeof import("../infra/tmp-o-dir.js")>(
      "../infra/tmp-o-dir.js",
    );
    return {
      ...actual,
      resolvePreferredOTmpDir,
    };
  });

  Object.defineProperty(process, "getBuiltinModule", {
    configurable: true,
    value: params?.nodeFsAvailable ? (id: string) => (id === "fs" ? {} : undefined) : undefined,
  });

  const module = await importFreshModule<LoggerModule>(
    import.meta.url,
    `./logger.js?scope=${params?.nodeFsAvailable ? "node-safe" : "browser-safe"}`,
  );
  return { module, resolvePreferredOTmpDir };
}

describe("logging/logger import", () => {
  afterEach(() => {
    vi.doUnmock("../infra/tmp-o-dir.js");
    Object.defineProperty(process, "getBuiltinModule", {
      configurable: true,
      value: originalGetBuiltinModule,
    });
  });

  it("does not qualify a file when constructing a silent logger", async () => {
    const resolvePreferredOTmpDir = vi.fn(() => {
      throw new Error("unexpected temp resolution");
    });
    const { module } = await importLoggerWithMockedTempResolver({
      nodeFsAvailable: true,
      resolvePreferredOTmpDir,
    });

    expect(resolvePreferredOTmpDir).not.toHaveBeenCalled();

    module.applyLoggingConfig(undefined);
    try {
      expect(module.getLogger().info("silent log")).toBeUndefined();
      expect(resolvePreferredOTmpDir).not.toHaveBeenCalled();
    } finally {
      module.resetLogger();
    }
  });

  it("disables file logging when imported in a browser-like environment", async () => {
    const { module, resolvePreferredOTmpDir } = await importLoggerWithMockedTempResolver();

    expect(await module.getResolvedLoggerSettings()).toStrictEqual({
      level: "silent",
      file: "/tmp/o/o.log",
      maxFileBytes: 100 * 1024 * 1024,
    });
    expect(module.isFileLogLevelEnabled("info")).toBe(false);
    expect(module.getLogger().info("browser-safe")).toBeUndefined();
    expect(resolvePreferredOTmpDir).not.toHaveBeenCalled();
  });
});
