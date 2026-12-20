import type { Transferable } from "node:worker_threads";
import type { SqliteTransactionOptions } from "../infra/sqlite-transaction.js";
import type { DatabasePathIdentity } from "../infra/sqlite-worker-identity.js";
import type {
  OAgentDatabase,
  OAgentDatabaseOptions,
} from "./o-agent-db-contract.js";
import type { OStateDatabase } from "./o-state-db-contract.js";

export type AgentWorkerOperationContext = {
  open: () => OAgentDatabase;
  options: OAgentDatabaseOptions & { path: string };
  admit: (
    stage: "prepare" | "transaction" | "commit",
    publication?: unknown,
    transferList?: Transferable[],
  ) => void;
  writeTransaction: <T>(
    operationLabel: string,
    owner: string,
    write: (current: OAgentDatabase) => T,
    diagnosticContext?: SqliteTransactionOptions["diagnosticContext"],
    singleStatement?: boolean,
  ) => T;
  writeSharedTransaction?: <T>(
    source: DatabasePathIdentity,
    write: (current: OStateDatabase) => T,
  ) => T;
};
