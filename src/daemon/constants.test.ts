import { expect, it } from "vitest";
import {
  resolveGatewayNativeServiceIdentityConflict,
  resolveGatewayProfileSuffix,
  resolveGatewayServiceDescription,
  resolveGatewaySystemdServiceNameCandidates,
  resolveNodeServiceIdentityEnvironment,
} from "./constants.js";

it.each([
  [undefined, "ai.o.node", "o-node", "Aurotrone Node", "node"],
  ["default", "ai.o.node", "o-node", "Aurotrone Node", "node"],
  ["work", "ai.o.node.work", "o-node-work", "Aurotrone Node (work)", "node-work"],
])("scopes node service identities to profile %s", (profile, launchd, systemd, windows, log) => {
  expect(resolveNodeServiceIdentityEnvironment({ AUROTRONE_PROFILE: profile })).toMatchObject({
    AUROTRONE_LAUNCHD_LABEL: launchd,
    AUROTRONE_SYSTEMD_UNIT: systemd,
    AUROTRONE_WINDOWS_TASK_NAME: windows,
    AUROTRONE_LOG_PREFIX: log,
  });
});

it.each([
  [undefined, ["o-gateway", "aurotrone"]],
  ["default", ["o-gateway", "aurotrone"]],
  ["lisa", ["o-gateway-lisa", "o-lisa"]],
  ["node", ["o-gateway-node"]],
  ["gateway", ["o-gateway-gateway"]],
  ["gateway-lisa", ["o-gateway-gateway-lisa"]],
] as const)("resolves canonical and unambiguous legacy candidates for %s", (profile, expected) => {
  expect(resolveGatewaySystemdServiceNameCandidates(profile)).toEqual(expected);
});

it.each([
  ["darwin", "AUROTRONE_LAUNCHD_LABEL", "ai.o.gateway"],
  ["linux", "AUROTRONE_SYSTEMD_UNIT", "o-gateway.service"],
  ["win32", "AUROTRONE_WINDOWS_TASK_NAME", "\\Aurotrone Gateway (other)"],
] as const)("rejects %s identity overrides for named profiles", (platform, envKey, value) => {
  expect(
    resolveGatewayNativeServiceIdentityConflict(
      { AUROTRONE_PROFILE: "work", [envKey]: value },
      platform,
    ),
  ).toMatchObject({ envKey });
});

it.each([
  ["linux", { AUROTRONE_PROFILE: "work", AUROTRONE_SYSTEMD_UNIT: "o-gateway-work" }],
  ["linux", { AUROTRONE_SYSTEMD_UNIT: "custom-gateway.service" }],
  ["win32", { AUROTRONE_PROFILE: "work", AUROTRONE_WINDOWS_TASK_NAME: "Aurotrone Gateway (work)" }],
] as const)("accepts canonical or default-profile %s identities: %j", (platform, env) => {
  expect(resolveGatewayNativeServiceIdentityConflict(env, platform)).toBeNull();
});

it("trims whitespace from profile suffixes", () => {
  expect(resolveGatewayProfileSuffix("  staging  ")).toBe("-staging");
});

it.each([
  [{ AUROTRONE_PROFILE: "work" }, "Aurotrone Gateway (profile: work)"],
  [{ AUROTRONE_SERVICE_VERSION: "2026.1.10" }, "Aurotrone Gateway"],
] as const)(
  "describes the service using profile, not legacy version metadata: %j",
  (env, expected) => {
    expect(resolveGatewayServiceDescription({ env })).toBe(expected);
  },
);
