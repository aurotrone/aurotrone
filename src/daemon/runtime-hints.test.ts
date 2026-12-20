import { afterEach, describe, expect, it, vi } from "vitest";
import { buildPlatformRuntimeLogHints, buildPlatformServiceStartHints } from "./runtime-hints.js";

afterEach(() => vi.unstubAllGlobals());

describe("buildPlatformRuntimeLogHints", () => {
  it("renders launchd log hints on darwin", () => {
    expect(
      buildPlatformRuntimeLogHints({
        platform: "darwin",
        env: {
          HOME: "/Users/test",
          AUROTRONE_STATE_DIR: "/tmp/o-state",
          AUROTRONE_LOG_PREFIX: "gateway",
        },
        systemdServiceName: "o-gateway",
        windowsTaskName: "Aurotrone Gateway",
      }),
    ).toEqual([
      "Launchd stdout and stderr (if installed): /Users/test/Library/Logs/o/gateway.log",
      "Restart attempts: /tmp/o-state/logs/gateway-restart.log",
    ]);
  });

  it("renders systemd and windows hints by platform", () => {
    expect(
      buildPlatformRuntimeLogHints({
        platform: "linux",
        env: {
          AUROTRONE_STATE_DIR: "/tmp/o-state",
        },
        systemdServiceName: "o-gateway",
        windowsTaskName: "Aurotrone Gateway",
      }),
    ).toEqual([
      "Logs: journalctl --user -u o-gateway.service -n 200 --no-pager",
      "Restart attempts: /tmp/o-state/logs/gateway-restart.log",
    ]);
    expect(
      buildPlatformRuntimeLogHints({
        platform: "win32",
        env: {
          AUROTRONE_STATE_DIR: "/tmp/o-state",
        },
        systemdServiceName: "o-gateway",
        windowsTaskName: "Aurotrone Gateway",
      }),
    ).toEqual([
      'Logs: schtasks /Query /TN "Aurotrone Gateway" /V /FO LIST',
      "Restart attempts: /tmp/o-state/logs/gateway-restart.log",
    ]);
  });
});

describe("buildPlatformServiceStartHints", () => {
  it("builds platform-specific service start hints", () => {
    vi.stubGlobal("process", { ...process, platform: "darwin" });
    expect(
      buildPlatformServiceStartHints({
        installHint: "aurotrone gateway install",
        startCommand: "aurotrone gateway",
        launchAgentPlistPath: "~/Library/LaunchAgents/com.o.gateway.plist",
        systemdServiceName: "o-gateway",
        windowsTaskName: "Aurotrone Gateway",
      }),
    ).toEqual([
      "aurotrone gateway install",
      "aurotrone gateway",
      "launchctl bootstrap gui/$UID ~/Library/LaunchAgents/com.o.gateway.plist",
    ]);
    vi.stubGlobal("process", { ...process, platform: "linux" });
    expect(
      buildPlatformServiceStartHints({
        installHint: "aurotrone gateway install",
        startCommand: "aurotrone gateway",
        launchAgentPlistPath: "~/Library/LaunchAgents/com.o.gateway.plist",
        systemdServiceName: "o-gateway",
        windowsTaskName: "Aurotrone Gateway",
      }),
    ).toEqual([
      "aurotrone gateway install",
      "aurotrone gateway",
      "systemctl --user start o-gateway.service",
    ]);
  });
});
