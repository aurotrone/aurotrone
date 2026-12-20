import { expect, it } from "vitest";
import { closeOAgentDatabaseByPathAsync } from "../state/o-agent-db-lifecycle.js";
import { openOAgentDatabase } from "../state/o-agent-db.js";
import { withOTestState } from "../test-utils/o-test-state.js";
import { captureSqliteDatabaseAdmissions } from "./sqlite-database-admission.js";
import { createOwnedWorkerTaskPool } from "./worker-task-pool.js";
import type {
  SqliteIdleInput,
  SqliteIdleReply,
} from "./worker-task-pool.sqlite-idle.test-support.js";

it("retires a cold-imported reader after its task, then reopens and explicitly closes in the same worker", async () => {
  await withOTestState({ scenario: "minimal" }, async (state) => {
    const options = { agentId: "main", env: state.env };
    const { path } = openOAgentDatabase(options);
    await closeOAgentDatabaseByPathAsync(path);
    const pool = createOwnedWorkerTaskPool<SqliteIdleInput, SqliteIdleReply>({
      workerUrl: new URL("./worker-task-pool.sqlite-idle.test-support.ts", import.meta.url),
      maxWorkers: 1,
      idleTimeoutMs: 0,
    });
    try {
      const first = await pool.run({ path }, {});
      expect(first).toMatchObject({ retained: true, open: true, reused: false });
      const record = captureSqliteDatabaseAdmissions().find((entry) => entry.location === path)!;
      const reference = new Int32Array(record.references.get(first.threadId)!);
      expect(Atomics.load(reference, 0)).toBe(1);
      expect(await pool.run({ path }, {})).toEqual({ ...first, reused: true });

      expect(await pool.run({ expire: true }, {})).toEqual({
        threadId: first.threadId,
        retained: false,
        open: false,
      });
      expect(Atomics.load(reference, 0)).toBe(0);
      const reopened = openOAgentDatabase(options);
      expect(reopened.db.isOpen).toBe(true);
      await closeOAgentDatabaseByPathAsync(path);

      expect(await pool.run({ path }, {})).toEqual(first);
      const nextRecord = captureSqliteDatabaseAdmissions().find(
        (entry) => entry.location === path,
      )!;
      const nextReference = new Int32Array(nextRecord.references.get(first.threadId)!);
      expect(Atomics.load(nextReference, 0)).toBe(1);
      await pool.closeResources();
      expect(Atomics.load(nextReference, 0)).toBe(0);
      expect(await pool.run({ expire: true }, {})).toEqual({
        threadId: first.threadId,
        retained: false,
        open: false,
      });
    } finally {
      await pool.close();
    }
  });
});

it.each([
  { label: "a retained native handle", closeNative: false },
  { label: "an explicitly closed native handle", closeNative: true },
])(
  "releases read-only worker admission references after exiting with $label",
  async ({ closeNative }) => {
    await withOTestState({ scenario: "minimal" }, async (state) => {
      const { path, db } = openOAgentDatabase({ agentId: "main", env: state.env });
      const pool = createOwnedWorkerTaskPool<SqliteIdleInput, SqliteIdleReply>(
        {
          workerUrl: new URL("./worker-task-pool.sqlite-idle.test-support.ts", import.meta.url),
          maxWorkers: 1,
          idleTimeoutMs: 0,
        },
        { databaseAccess: "read-only" },
      );
      try {
        const reader = await pool.run({ path }, {});
        expect(reader).toMatchObject({ retained: true, open: true });
        if (closeNative) {
          await pool.closeResources();
        }
        await pool.close();
        const admitted = captureSqliteDatabaseAdmissions().find(
          (entry) => entry.location === path,
        )!;
        expect(admitted.references.has(reader.threadId)).toBe(false);
        expect(db.prepare("SELECT 42 AS value").get()).toEqual({ value: 42 });
      } finally {
        await pool.close();
        await closeOAgentDatabaseByPathAsync(path);
      }
      expect(captureSqliteDatabaseAdmissions().some((entry) => entry.location === path)).toBe(
        false,
      );
    });
  },
);
