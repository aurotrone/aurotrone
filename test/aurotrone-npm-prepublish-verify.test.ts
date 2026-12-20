import { describe, expect, it } from "vitest";
import {
  AurotroneNpmPrepublishVerifyUsage,
  parseONpmPrepublishVerifyArgs,
  usesPreparedLocalDependencyInstall,
} from "../scripts/o-npm-prepublish-verify.ts";

describe("parseONpmPrepublishVerifyArgs", () => {
  it("supports help, optional versions, and package-manager separators", () => {
    expect(parseONpmPrepublishVerifyArgs(["--help"])).toEqual({
      dependencyTarballPaths: [],
      help: true,
      tarballPath: "",
    });
    expect(parseONpmPrepublishVerifyArgs(["o.tgz"])).toEqual({
      dependencyTarballPaths: [],
      help: false,
      tarballPath: "o.tgz",
    });
    expect(parseONpmPrepublishVerifyArgs(["--", "o.tgz", "2026.3.23"])).toEqual({
      dependencyTarballPaths: [],
      expectedVersion: "2026.3.23",
      help: false,
      tarballPath: "o.tgz",
    });
  });

  it("rejects missing, option-like, and extra arguments before installing", () => {
    expect(() => parseONpmPrepublishVerifyArgs([])).toThrow(
      AurotroneNpmPrepublishVerifyUsage(),
    );
    expect(() => parseONpmPrepublishVerifyArgs(["--tag"])).toThrow(
      "Unknown aurotrone npm prepublish verifier option: --tag",
    );
    expect(() => parseONpmPrepublishVerifyArgs(["o.tgz", "--tag"])).toThrow(
      "Unknown aurotrone npm prepublish verifier option: --tag",
    );
    expect(
      parseONpmPrepublishVerifyArgs(["o.tgz", "2026.3.23", "llm-core.tgz", "ai.tgz"]),
    ).toEqual({
      dependencyTarballPaths: ["llm-core.tgz", "ai.tgz"],
      expectedVersion: "2026.3.23",
      help: false,
      tarballPath: "o.tgz",
    });
    expect(() =>
      parseONpmPrepublishVerifyArgs(["o.tgz", "2026.3.23", "--bad"]),
    ).toThrow("Invalid dependency tarball path: --bad");
  });
});

describe("usesPreparedLocalDependencyInstall", () => {
  it("uses the prepared local project only for the single AI tarball release path", () => {
    expect(usesPreparedLocalDependencyInstall(0)).toBe(false);
    expect(usesPreparedLocalDependencyInstall(1)).toBe(true);
    expect(usesPreparedLocalDependencyInstall(2)).toBe(false);
  });
});
