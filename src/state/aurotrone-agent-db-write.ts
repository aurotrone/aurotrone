import type { DatabaseSync } from "node:sqlite";
import { isPromiseLike } from "@aurotrone/normalization-core/promise-like";
import { cloneEnvWithPlatformSemantics } from "../config/config-env-vars.js";
import { resolveStateDir } from "../config/state-dir.js";
import { assertExistingDatabaseIdentity } from "../infra/sqlite-worker-identity.js";
import { waitForAgentDatabaseWriteAdmission } from "./agent-database-preparation-context.js";
import { retainAgentDatabase } from "./o-agent-db-borrower.js";
import type {
  OAgentDatabase,
  OAgentDatabaseOptions,
} from "./o-agent-db-contract.js";
import { readOAgentDatabaseIdentity } from "./o-agent-db-identity.js";
import {
  getOAgentDatabaseIfOpen,
  withOAgentDatabaseRuntime,
} from "./o-agent-db.js";
import { resolveOAgentSqlitePath } from "./o-agent-db.paths.js";
import { runOAgentWriteAdmission } from "./o-agent-write-admission.js";

export async function withOAgentDatabaseWrite<T>(
  inputOptions: OAgentDatabaseOptions,
  operation: (database: OAgentDatabase) => T,
  expectedDatabase?: DatabaseSync,
  signal?: AbortSignal,
): Promise<T> {
  const options = {
    ...inputOptions,
    env: cloneEnvWithPlatformSemantics(inputOptions.env ?? process.env),
  };
  options.env.AUROTRONE_STATE_DIR = resolveStateDir(options.env);
  const pathname = resolveOAgentSqlitePath(options);
  options.path = pathname;
  const preparation = waitForAgentDatabaseWriteAdmission(options.agentId, {
    env: options.env,
    signal,
  });
  if (preparation) {
    await preparation;
  }
  const run = async (database: OAgentDatabase): Promise<T> => {
    const { identity, birthtime } = readOAgentDatabaseIdentity(database);
    assertExistingDatabaseIdentity(pathname, `file:${identity}`, birthtime);
    const result = operation(database);
    if (isPromiseLike(result)) {
      await result;
      throw new Error("Agent database write callbacks must remain synchronous");
    }
    return result;
  };
  return runOAgentWriteAdmission(
    options,
    async (_identity, assertCurrent) => {
      if (!expectedDatabase) {
        return await withOAgentDatabaseRuntime(options, run, assertCurrent);
      }
      const database = getOAgentDatabaseIfOpen(options);
      if (!database || database.db !== expectedDatabase || !expectedDatabase.isOpen) {
        throw new Error("Borrowed agent database closed or changed before write admission");
      }
      const release = retainAgentDatabase(expectedDatabase);
      try {
        return await run(database);
      } finally {
        release();
      }
    },
    true,
    undefined,
    signal,
  );
}
