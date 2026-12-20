import { afterEach, expect, it, vi } from "vitest";
import type { LaneState } from "../../scripts/lib/cross-os-release-checks/config.ts";

const mocks = vi.hoisted(() => ({
  runInstalledCli: vi.fn(),
  runO: vi.fn(),
}));

vi.mock("../../scripts/lib/cross-os-release-checks/installed.ts", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../../scripts/lib/cross-os-release-checks/installed.ts")
  >()),
  runInstalledCli: mocks.runInstalledCli,
}));

vi.mock("../../scripts/lib/cross-os-release-checks/runtime.ts", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../../scripts/lib/cross-os-release-checks/runtime.ts")
  >()),
  runO: mocks.runO,
}));

import { installLaneCompanions } from "../../scripts/lib/cross-os-release-checks/lane-companions.ts";

const lane: LaneState = {
  name: "fresh",
  rootDir: "/tmp/o-release",
  prefixDir: "/tmp/o-release/prefix",
  homeDir: "/tmp/o-release/home",
  stateDir: "/tmp/o-release/state",
  appDataDir: "/tmp/o-release/app-data",
  gatewayPort: 18789,
  phaseTimings: [],
};
const companions = [
  { name: "@aurotrone/codex", tarballPath: "/tmp/o-codex.tgz" },
  { name: "@aurotrone/discord", tarballPath: "/tmp/o-discord.tgz" },
];
const env = { HOME: lane.homeDir };
const installArgs = ["plugins", "install"];
const success = { exitCode: 0, stdout: "", stderr: "" };
function install(cliPath?: string) {
  return installLaneCompanions({
    companions,
    logsDir: "/tmp/o-release/logs",
    lane: { ...lane, phaseTimings: [] },
    env,
    ...(cliPath ? { cliPath } : {}),
  });
}

afterEach(() => vi.resetAllMocks());

it.each([
  { cliPath: undefined, runner: "packaged", supported: true },
  { cliPath: "/tmp/o", runner: "installed", supported: false },
] as const)("probes capability consent once via $runner", async ({ cliPath, supported }) => {
  const runner = cliPath ? mocks.runInstalledCli : mocks.runO;
  runner
    .mockResolvedValueOnce({
      ...success,
      stdout: supported ? "  --accept-capabilities  Accept declared capabilities\n" : "Usage\n",
    })
    .mockResolvedValue(success);

  await install(cliPath);
  const consent = supported ? ["--accept-capabilities"] : [];
  const expectedArgs = [
    [...installArgs, "--help"],
    ...companions.map(({ tarballPath }) =>
      installArgs.concat(`npm-pack:${tarballPath}`, "--force", consent),
    ),
  ];
  expect(runner.mock.calls).toEqual(
    expectedArgs.map((args) => [expect.objectContaining({ args, env })]),
  );
  expect(cliPath ? mocks.runO : mocks.runInstalledCli).not.toHaveBeenCalled();
});

it("fails the lane when the help probe fails", async () => {
  mocks.runO.mockRejectedValueOnce(new Error("help probe failed"));
  await expect(install()).rejects.toThrow("help probe failed");
  expect(mocks.runO).toHaveBeenCalledTimes(1);
});
