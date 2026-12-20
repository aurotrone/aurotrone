import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GatewayOIdConfig } from "../../config/types.gateway.js";

const effects = vi.hoisted(() => ({
  spawn: vi.fn(),
  fork: vi.fn(),
  execFile: vi.fn(),
  netCreateServer: vi.fn(),
  netConnect: vi.fn(),
  dgramCreateSocket: vi.fn(),
}));

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  spawn: effects.spawn,
  fork: effects.fork,
  execFile: effects.execFile,
}));
vi.mock("node:net", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:net")>();
  return {
    ...actual,
    default: { ...actual, createServer: effects.netCreateServer, connect: effects.netConnect },
    createServer: effects.netCreateServer,
    connect: effects.netConnect,
  };
});
vi.mock("node:dgram", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:dgram")>();
  return {
    ...actual,
    default: { ...actual, createSocket: effects.dgramCreateSocket },
    createSocket: effects.dgramCreateSocket,
  };
});

const { createOIdService } = await import("./service.js");

const log = { info: vi.fn(), warn: vi.fn() };
let fetchSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  fetchSpy = vi.spyOn(globalThis, "fetch");
});

afterEach(() => {
  vi.clearAllMocks();
  fetchSpy.mockRestore();
});

function expectNoEffects() {
  for (const effect of Object.values(effects)) {
    expect(effect).not.toHaveBeenCalled();
  }
  expect(fetchSpy).not.toHaveBeenCalled();
}

describe("Aurotrone ID with the Labs switch off", () => {
  it.each<[string, GatewayOIdConfig | undefined]>([
    ["absent", undefined],
    ["explicitly off", { enabled: false }],
    [
      "off with every service configured",
      {
        enabled: false,
        issuerUrl: "https://issuer.example.test/api/auth",
        discoveryUrl: "https://discovery.example.test",
        relayUrl: "https://relay.example.test/",
        loaderDomain: "loader.example.test",
      },
    ],
  ])("starts no child, opens no sockets and calls no service when %s", async (_label, config) => {
    const service = createOIdService({
      getConfig: () => config,
      getStateDir: () => "/nonexistent/o-id-inert-test",
      getGatewayServer: () => undefined,
      log,
    });

    await service.reconcileRuntimePolicy();
    expect(service.status()).toEqual({ state: "off" });
    await service.reconcileRuntimePolicy();
    await service.stop();

    expectNoEffects();
    expect(log.warn).not.toHaveBeenCalled();
  });

  it("reads only the local claw record for saved token bindings at Gateway start", async () => {
    const { createOIdAuthority } = await import("./authority.js");
    const { memoryStore } = await import("./o-id.test-support.js");
    const service = createOIdService({
      getConfig: () => ({ enabled: false, relayUrl: "https://relay.example.test/" }),
      getStateDir: () => "/nonexistent/o-id-inert-test",
      getGatewayServer: () => undefined,
      log,
      createAuthority: async () => createOIdAuthority(memoryStore()),
    });
    await service.loadTokenBindings();
    await service.reconcileRuntimePolicy();
    await service.stop();

    expectNoEffects();
    expect(log.warn).not.toHaveBeenCalled();
  });

  it("returns to inert after the switch turns off again", async () => {
    const { createOIdAuthority } = await import("./authority.js");
    const { memoryStore } = await import("./o-id.test-support.js");
    let config: GatewayOIdConfig | undefined = { enabled: true };
    const service = createOIdService({
      getConfig: () => config,
      getStateDir: () => "/nonexistent/o-id-inert-test",
      getGatewayServer: () => undefined,
      log,
      createAuthority: async () => createOIdAuthority(memoryStore()),
    });
    await service.reconcileRuntimePolicy();
    vi.clearAllMocks();

    config = { enabled: false, relayUrl: "https://relay.example.test/" };
    await service.reconcileRuntimePolicy();

    expect(service.status()).toEqual({ state: "off" });
    await expect(service.publish()).resolves.toBeUndefined();
    expectNoEffects();
  });
});
