import type { EngineConnection } from "../infra/sql-connection.js";
import type {
  OStateLeaseAcquisition,
  OStateLeaseIdentity,
} from "./o-state-lease.types.js";

export type OStateLeaseContext = {
  signal: AbortSignal;
  assertCurrent(this: void): void;
  renew?(this: void): void;
  assertOwned(this: void): void;
  assertOwnedAsync?(this: void): Promise<void>;
  assertOwnedInTransaction(database: EngineConnection): void;
  holdWriteFence?(
    this: void,
    database: EngineConnection,
  ): { renew(): string | undefined } | undefined;
};

export type OStateAsyncLeaseContext = {
  signal: AbortSignal;
  assertCurrent(this: void): void;
  assertOwned(): Promise<void>;
  renew(): Promise<void>;
};

export type OStateWorkerLeaseContext =
  | OStateLeaseContext
  | OStateAsyncLeaseContext;

export type OStateLeasePreparedCommand = "plugins.metadata.index.refresh";

export type OStateLeaseLifecycleOperations = {
  "stateLease.acquire": {
    input: {
      identity: OStateLeaseIdentity;
      leaseMs: number;
      operationLabel: string;
      prepareCommand?: OStateLeasePreparedCommand;
      observeExpiry?: true;
      schemaPolicy?: "existing";
      processBound?: boolean;
    };
    output: OStateLeaseAcquisition;
  };
  "stateLease.verify": {
    input: { identity: OStateLeaseIdentity };
    output: number;
  };
  "stateLease.renew": {
    input: {
      identity: OStateLeaseIdentity;
      leaseMs: number;
      operationLabel: string;
    };
    output: number;
  };
  "stateLease.release": {
    input: {
      identity: OStateLeaseIdentity;
      operationLabel: string;
      databaseIdentity: string;
    };
    output: void;
  };
};
