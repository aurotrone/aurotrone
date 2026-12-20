import { executeExistingOStateRead } from "../state/o-state-db-readonly.js";
import type { OStateDatabaseOptions } from "../state/o-state-db.js";
import type { OStateReadCommand } from "../state/o-state-read.types.js";
import {
  captureOStateReadWorkerContext,
  captureOStateWorkerContext,
} from "../state/o-state-worker-context.js";
import { runOStateWorkerOperation } from "../state/o-state-worker-store.js";
import {
  prepareSqliteAuditRecord,
  type SequencedSqliteAuditRecordEntry,
} from "./sqlite-audit-record.kernel.js";
import { createSqliteWorkerWriteAdmission } from "./sqlite-worker-store.js";

export function createSqliteAuditRecordReader<T>(
  options: Pick<OStateDatabaseOptions, "path" | "env"> & {
    scope: string;
    assertCurrent?: () => void;
  },
) {
  const context = captureOStateReadWorkerContext(options);
  const source = { path: context.admission.databasePath, env: context.environment };
  const scope = options.scope;
  const assertCurrent = () => {
    context.admission.assertCurrent();
    options.assertCurrent?.();
  };
  const read = async <Command extends OStateReadCommand>(command: Command) => {
    assertCurrent();
    const result = await executeExistingOStateRead(source, command, { context });
    assertCurrent();
    return result;
  };
  return {
    assertCurrent,
    async configAuditFacts(lastSeenAuditSequence: number) {
      const result = await read({
        type: "diagnostic.configAuditFacts",
        input: { scope, lastSeenAuditSequence },
      });
      if (!result) {
        return { auditSequence: 0, recentExternalEdit: false };
      }
      const { auditSequence, recentExternalEdit } = result;
      return { auditSequence, recentExternalEdit };
    },
    async latest(params: {
      limit: number;
      beforeSequence?: number;
    }): Promise<SequencedSqliteAuditRecordEntry<T>[]> {
      assertCurrent();
      const limit = Math.max(0, Math.floor(params.limit));
      if (limit === 0) {
        return [];
      }
      const result = await read({
        type: "diagnostic.latest",
        input: { scope, limit, beforeSequence: params.beforeSequence },
      });
      if (!result) {
        return [];
      }
      // SAFETY: This scope retains the native store's generic JSON payload contract.
      return result.entries as SequencedSqliteAuditRecordEntry<T>[];
    },
  };
}

export function createSqliteAuditRecordWriter<T>(
  options: Pick<OStateDatabaseOptions, "path" | "env"> & {
    scope: string;
    maxEntries: number;
    assertCurrent?: () => void;
  },
) {
  const context = captureOStateWorkerContext(options);
  const scope = {
    scope: options.scope,
    maxEntries: Math.max(1, Math.floor(options.maxEntries)),
  };
  const assertCurrent = () => {
    context.admission.assertCurrent();
    options.assertCurrent?.();
  };
  const admission = {
    assertCurrent,
    createAdmission: createSqliteWorkerWriteAdmission(assertCurrent, [
      context.admission.databasePath,
    ]),
  };
  return {
    assertCurrent,
    async register(key: string, value: T, createdAt = Date.now()): Promise<void> {
      const input = {
        ...scope,
        record: prepareSqliteAuditRecord(scope.scope, { key, value, createdAt }),
      };
      await runOStateWorkerOperation(
        context,
        (store) => store.execute({ type: "diagnostic.register", input }),
        admission,
      );
    },
    compareAndSet: async (
      key: string,
      expectedValue: T | null,
      value: T | null,
      createdAt = Date.now(),
    ): Promise<boolean> => {
      const input = {
        ...scope,
        key,
        expectedPayloadJson: expectedValue === null ? null : JSON.stringify(expectedValue),
        record:
          value === null ? null : prepareSqliteAuditRecord(scope.scope, { key, value, createdAt }),
      };
      return await runOStateWorkerOperation(
        context,
        (store) => store.execute({ type: "diagnostic.compareAndSet", input }),
        admission,
      );
    },
  };
}
