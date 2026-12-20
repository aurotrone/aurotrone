import { MAX_TIMER_TIMEOUT_MS } from "@aurotrone/normalization-core/number-coercion";
import type {
  OStateAsyncLeaseContext,
  OStateLeaseContext,
  OStateLeasePreparedCommand,
} from "./o-state-lease-context.js";
import { OStateLeaseError } from "./o-state-lease-error.js";
import type { OStateLeaseDatabase } from "./o-state-lease-storage.js";
import type { OStateLeaseIdentity } from "./o-state-lease.types.js";
import type { OStateWorkerContext } from "./o-state-worker-context.types.js";

export type OStateLeaseOptions = {
  scope: string;
  key: string;
  database: OStateLeaseDatabase;
  leaseMs: number;
  waitMs: number;
  signal?: AbortSignal;
  prepareDatabase?: boolean;
  heartbeat?: "worker";
  processBound?: boolean;
  prepareCommand?: OStateLeasePreparedCommand;
  leaseLabel?: string;
  operationLabel?: string;
};

export type OStateLeaseInvocation<T> =
  | {
      kind: "native";
      options: OStateLeaseOptions;
      run: (lease: OStateLeaseContext, identity: OStateLeaseIdentity) => Promise<T>;
    }
  | {
      kind: "worker";
      options: OStateLeaseOptions;
      context: OStateWorkerContext;
      run: (
        lease: OStateAsyncLeaseContext,
        identity: OStateLeaseIdentity,
      ) => Promise<T>;
    };

const MIN_LEASE_MS = 1_000;
function invalidInput(message: string): OStateLeaseError {
  return new OStateLeaseError(message, { code: "AUROTRONE_STATE_LEASE_INVALID_INPUT" });
}

function validateDuration(value: number, label: string, minimum: number, maximum: number): number {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw invalidInput(`${label} must be an integer between ${minimum} and ${maximum}`);
  }
  return value;
}

function validateNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== "string" || !value.trim() || value.includes("\0")) {
    throw invalidInput(`${label} must be a non-empty string without NUL bytes`);
  }
  return value;
}

export function validateOStateLeaseOptions(options: OStateLeaseOptions) {
  const database = options.database;
  const leaseLabel =
    options.leaseLabel === undefined
      ? "state lease"
      : validateNonEmptyString(options.leaseLabel, "state lease label");
  const operationLabel =
    options.operationLabel === undefined
      ? "state.lease"
      : validateNonEmptyString(options.operationLabel, "state lease operationLabel");
  return {
    scope: validateNonEmptyString(options.scope, `${leaseLabel} scope`),
    key: validateNonEmptyString(options.key, `${leaseLabel} key`),
    database,
    leaseMs: validateDuration(
      options.leaseMs,
      `${leaseLabel} leaseMs`,
      MIN_LEASE_MS,
      MAX_TIMER_TIMEOUT_MS,
    ),
    waitMs: validateDuration(options.waitMs, `${leaseLabel} waitMs`, 0, MAX_TIMER_TIMEOUT_MS),
    signal: options.signal,
    prepareDatabase: options.prepareDatabase === true,
    heartbeat: options.heartbeat,
    processBound: options.processBound === true,
    leaseLabel,
    operationLabel,
    prepareCommand: database.schemaPolicy === "existing" ? undefined : options.prepareCommand,
  };
}
