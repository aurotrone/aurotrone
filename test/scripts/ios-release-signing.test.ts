import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SCRIPT = path.join(process.cwd(), "scripts", "ios-release-signing.mjs");

function runSigningResult(args: string[]) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function runSigning(mode: string): string {
  return execFileSync(process.execPath, [SCRIPT, "--mode", mode], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

describe("scripts/ios-release-signing.mjs", () => {
  it.each([
    ["--mode", "--manifest"],
    ["--mode", "-h"],
    ["--manifest", "-h"],
  ])("rejects missing values for %s before reading signing manifests", (...args) => {
    const result = runSigningResult(args);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`Missing value for ${args[0]}.`);
    expect(result.stderr).not.toContain("ENOENT");
    expect(result.stdout).toBe("");
  });

  it("emits manual App Store profile settings for every signed target", () => {
    const output = runSigning("xcconfig");

    expect(output).toContain("AUROTRONE_CODE_SIGN_STYLE = Manual");
    expect(output).toContain("AUROTRONE_CODE_SIGN_IDENTITY = Apple Distribution");
    expect(output).toContain("AUROTRONE_APP_GROUP_ID = group.ai.ofoundation.app.shared");
    expect(output).toContain("AUROTRONE_APP_PROFILE = Aurotrone App Store ai.ofoundation.app");
    expect(output).toContain(
      "AUROTRONE_SHARE_PROFILE = Aurotrone App Store ai.ofoundation.app.share",
    );
    expect(output).toContain(
      "AUROTRONE_ACTIVITY_WIDGET_PROFILE = Aurotrone App Store ai.ofoundation.app.activitywidget",
    );
    expect(output).toContain(
      "AUROTRONE_WATCH_APP_PROFILE = Aurotrone App Store ai.ofoundation.app.watchkitapp",
    );
    expect(output).not.toContain("AUROTRONE_WATCH_EXTENSION_PROFILE");
  });

  it("documents the canonical release signing plan", () => {
    const output = runSigning("plan");

    expect(output).toContain("Team ID: FWJYW4S8P8");
    expect(output).toContain("Signing repo: git@github.com:o/apps-signing.git");
    expect(output).toContain("Signing branch: main");
    expect(output).toContain("Signing setup and sync: Fastlane match");
    expect(output).not.toContain("OWatchExtension");
    expect(output).toContain(
      "capabilities: PUSH_NOTIFICATIONS, APP_GROUPS, APP_ATTEST, HEALTH_KIT",
    );
    expect(output).toContain("app groups: group.ai.ofoundation.app.shared");
  });
});
