import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { expectDefined } from "@aurotrone/normalization-core/expect";
import { afterEach, expect, it, vi } from "vitest";
import { useAutoCleanupTempDirTracker } from "../../test/helpers/temp-dir.js";
import {
  mergeWorkspaceSetupState,
  readWorkspaceStateSnapshot,
  replaceWorkspaceAttestation,
} from "../agents/workspace-state-store.js";
import { withExistingOStateSchema } from "../state/o-state-db-schema-policy.js";
import {
  closeOStateDatabaseAsync,
  openOStateDatabase,
} from "../state/o-state-db.js";
import type { OStateWorkerLeaseContext } from "../state/o-state-lease-context.js";
import { runWithOStateLeasesWorker } from "../state/o-state-lease-worker-operation.js";
import { withOStateLeaseAsync } from "../state/o-state-lease.js";
import type { OStateLeaseIdentity } from "../state/o-state-lease.types.js";
import { captureOStateWorkerContext } from "../state/o-state-worker-context.js";
import type { OStateWorkerContext } from "../state/o-state-worker-context.types.js";
import {
  mergeWorkspaceBootstrapSetupStateForAdd,
  rollbackWorkspaceBootstrapSeedForAdd,
} from "./add-state-write.js";

const dirs = useAutoCleanupTempDirTracker((cleanup) =>
  afterEach(async () => {
    await closeOStateDatabaseAsync();
    cleanup();
  }),
);
afterEach(() => vi.unstubAllEnvs());
const bootstrapSeededAt = "2026-10-28T03:00:00.000Z";
const nowMs = Date.parse(bootstrapSeededAt);
const lease = (scope: string) =>
  ({ scope, key: "bootstrap-worker", leaseMs: 60_000, waitMs: 0, heartbeat: "worker" }) as const;
const bootstrapSha256 = "a".repeat(64);

type Fixture = {
  workspaceDir: string;
  context: OStateWorkerContext;
  leases: readonly OStateWorkerLeaseContext[];
  read: () => ReturnType<typeof readWorkspaceStateSnapshot>;
};

async function withAddLeases(run: (fixture: Fixture) => Promise<void>) {
  const root = dirs.make("template-bootstrap-worker-");
  const workspaceDir = path.join(root, "workspace");
  await mkdir(workspaceDir);
  const env = {
    ...process.env,
    AUROTRONE_STATE_DIR: path.join(root, "state"),
    AUROTRONE_CONFIG_PATH: path.join(root, "aurotrone.json"),
  };
  vi.stubEnv("AUROTRONE_STATE_DIR", env.AUROTRONE_STATE_DIR);
  vi.stubEnv("AUROTRONE_CONFIG_PATH", env.AUROTRONE_CONFIG_PATH);
  const database = openOStateDatabase({ env });
  await withExistingOStateSchema({ path: database.path }, async () => {
    const context = captureOStateWorkerContext({ env });
    await withOStateLeaseAsync(
      lease("core:template-add-allocation"),
      context,
      async (allocation) =>
        withOStateLeaseAsync(lease("core:agent-deletion"), context, async (agent) => {
          await Promise.all([allocation.assertOwned(), agent.assertOwned()]);
          await run({
            workspaceDir,
            context,
            leases: [allocation, agent],
            read: () => readWorkspaceStateSnapshot(workspaceDir, { env, readOnly: true }),
          });
        }),
    );
  });
}

it("persists bootstrap setup through the real worker under both live Add leases", async () => {
  await withAddLeases(async (fixture) => {
    await expect(
      mergeWorkspaceBootstrapSetupStateForAdd(
        fixture.workspaceDir,
        bootstrapSeededAt,
        bootstrapSha256,
        nowMs,
        { stateMode: "worker", leaseSet: fixture },
      ),
    ).resolves.toEqual({ version: 1, bootstrapSeededAt });
    expect(await fixture.read()).toMatchObject({
      setupExists: true,
      setup: { version: 1, bootstrapSeededAt },
      attestation: { generatedHashes: new Map([["BOOTSTRAP.md", bootstrapSha256]]) },
    });
  });
});

it.each(["owned", "different", "completed"] as const)(
  "rolls back only the owned seed while preserving workspace attestation (%s)",
  async (mode) => {
    await withAddLeases(async (fixture) => {
      const options = { stateMode: "worker" as const, leaseSet: fixture };
      await mergeWorkspaceBootstrapSetupStateForAdd(
        fixture.workspaceDir,
        bootstrapSeededAt,
        bootstrapSha256,
        nowMs,
        options,
      );
      await replaceWorkspaceAttestation({
        workspaceDir: fixture.workspaceDir,
        attestedAtMs: nowMs,
        generatedHashes: new Map(),
        nowMs,
      });
      if (mode === "completed") {
        await mergeWorkspaceSetupState(
          fixture.workspaceDir,
          { setupCompletedAt: bootstrapSeededAt },
          nowMs,
        );
      }
      await rm(fixture.workspaceDir, { recursive: true });
      await rollbackWorkspaceBootstrapSeedForAdd(
        fixture.workspaceDir,
        mode === "different" ? new Date(nowMs - 1).toISOString() : bootstrapSeededAt,
        options,
      );
      const snapshot = await fixture.read();
      expect(snapshot.attestation).toEqual({ attestedAtMs: nowMs, generatedHashes: new Map() });
      expect(snapshot.setup).toEqual({
        version: 1,
        ...(mode !== "owned" ? { bootstrapSeededAt } : {}),
        ...(mode === "completed" ? { setupCompletedAt: bootstrapSeededAt } : {}),
      });
    });
  },
);

it.each(["missing", "mismatched", "duplicate", "stale"] as const)(
  "refuses %s lease facts without publishing bootstrap setup",
  async (mode) => {
    await withAddLeases(async (fixture) => {
      const mutation = runWithOStateLeasesWorker(
        fixture.leases,
        fixture.context,
        (scope, identities) => {
          const first = expectDefined(identities[0], "allocation identity");
          const second = expectDefined(identities[1], "agent identity");
          const leases: readonly OStateLeaseIdentity[] | undefined = {
            missing: undefined,
            mismatched: [second, first],
            duplicate: [first, first],
            stale: [{ ...first, owner: "retired-owner" }, second],
          }[mode];
          return scope.execute({
            type: "templates.add.mergeBootstrapSetupState",
            input: {
              workspaceDir: fixture.workspaceDir,
              bootstrapSeededAt,
              bootstrapSha256,
              nowMs,
              ...(leases ? { leases } : {}),
            },
          });
        },
      );
      if (mode === "duplicate") {
        await expect(mutation).rejects.toThrow("distinct live leases");
      } else {
        await expect(mutation).rejects.toMatchObject({ code: "AUROTRONE_STATE_LEASE_LOST" });
      }
      const snapshot = await fixture.read();
      expect(snapshot).toMatchObject({ setupExists: false });
      expect(snapshot.attestation).toBeUndefined();
    });
  },
);

it.each(["seed", "rollback"] as const)(
  "refuses %s when the original caller is revoked at native commit",
  async (mode) => {
    await withAddLeases(async (fixture) => {
      if (mode === "rollback") {
        await mergeWorkspaceBootstrapSetupStateForAdd(
          fixture.workspaceDir,
          bootstrapSeededAt,
          bootstrapSha256,
          nowMs,
          { stateMode: "worker", leaseSet: fixture },
        );
      }
      let current = true;
      const revoked = new Error("Template Add authority retired before commit");
      await expect(
        runWithOStateLeasesWorker(
          fixture.leases,
          fixture.context,
          (scope, leases) =>
            scope.execute(
              mode === "seed"
                ? {
                    type: "templates.add.mergeBootstrapSetupState",
                    input: {
                      workspaceDir: fixture.workspaceDir,
                      bootstrapSeededAt,
                      bootstrapSha256,
                      nowMs,
                      leases,
                    },
                  }
                : {
                    type: "templates.add.rollbackBootstrapSeed",
                    input: { workspaceDir: fixture.workspaceDir, bootstrapSeededAt, leases },
                  },
            ),
          {
            assertCurrent: () => {
              if (!current) {
                throw revoked;
              }
            },
            beforeCommit: () => {
              current = false;
            },
          },
        ),
      ).rejects.toThrow(revoked.message);
      expect(current).toBe(false);
      if (mode === "seed") {
        expect((await fixture.read()).attestation).toBeUndefined();
      }
      expect(await fixture.read()).toMatchObject(
        mode === "seed" ? { setupExists: false } : { setup: { version: 1, bootstrapSeededAt } },
      );
    });
  },
);
