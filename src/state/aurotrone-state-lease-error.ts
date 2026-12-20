import { extractErrorCode, toErrorObject } from "@aurotrone/normalization-core/error-coercion";
import {
  formatSqliteErrorCodeSuffix,
  isSqliteLockError,
} from "../infra/sqlite-error-diagnostics.js";
import { SqliteWorkerAdmissionTimeoutError } from "../infra/sqlite-worker-error.js";
import { formatStateLeaseLoss } from "../shared/state-lease-loss-format.js";
import type { StateLeaseLoss } from "../shared/state-lease-loss.js";

export function isRetryableLeaseRenewalError(error: unknown): boolean {
  return isSqliteLockError(error) || error instanceof SqliteWorkerAdmissionTimeoutError;
}

export function formatLeaseRenewalError(error: unknown): string {
  const name = toErrorObject(error, "State lease renewal failed").name;
  const code = extractErrorCode(error);
  const safeCode = code && /^[A-Za-z0-9_-]{1,64}$/u.test(code) ? code : "unknown";
  return `errorName=${/^[A-Za-z][A-Za-z0-9_.]{0,63}$/u.test(name) ? name : "unknown"}, errorCode=${safeCode}${formatSqliteErrorCodeSuffix(error)}`;
}

export type OStateLeaseErrorCode =
  | "AUROTRONE_STATE_LEASE_INVALID_INPUT"
  | "AUROTRONE_STATE_LEASE_HELD"
  | "AUROTRONE_STATE_LEASE_ABORTED"
  | "AUROTRONE_STATE_LEASE_LOST"
  | "AUROTRONE_STATE_LEASE_STORAGE_FAILED";

type OStateLeaseAcquisitionFailure =
  | { kind: "held"; holder: { owner: string; epoch: number } }
  | { kind: "store-unavailable"; reason: "sqlite-busy" | "lifecycle-busy" | "storage-error" }
  | { kind: "aborted"; reason: "caller-signal"; elapsedMs: number };

export class OStateLeaseError extends Error {
  readonly code: OStateLeaseErrorCode;
  readonly loss?: StateLeaseLoss;

  constructor(
    message: string,
    options: { code: OStateLeaseErrorCode; cause?: unknown; loss?: StateLeaseLoss },
  ) {
    super(message, { cause: options.cause });
    this.name = "OStateLeaseError";
    this.code = options.code;
    this.loss = options.loss;
  }
}

export class OStateLeaseAcquisitionError extends OStateLeaseError {
  constructor(
    label: string,
    readonly outcome: OStateLeaseAcquisitionFailure,
    cause?: unknown,
  ) {
    super(
      outcome.kind === "held"
        ? `${label} is held by ${outcome.holder.owner} (lease epoch ${outcome.holder.epoch})`
        : outcome.kind === "aborted"
          ? `${label} acquisition was aborted after ${outcome.elapsedMs} ms by caller signal`
          : `failed to acquire ${label}: store unavailable (${outcome.reason})`,
      {
        code:
          outcome.kind === "held"
            ? "AUROTRONE_STATE_LEASE_HELD"
            : outcome.kind === "aborted"
              ? "AUROTRONE_STATE_LEASE_ABORTED"
              : "AUROTRONE_STATE_LEASE_STORAGE_FAILED",
        cause,
      },
    );
  }
}

export function toOStateLeaseVerificationError(
  identity: { scope: string; key: string; leaseLabel?: string },
  error: unknown,
): OStateLeaseError {
  return error instanceof OStateLeaseError
    ? error
    : new OStateLeaseError(
        `failed to verify ${identity.leaseLabel ?? "state lease"} ${identity.scope}/${identity.key}`,
        { code: "AUROTRONE_STATE_LEASE_STORAGE_FAILED", cause: error },
      );
}

export function createOStateLeaseError(
  code: OStateLeaseErrorCode,
  message: string,
  cause?: unknown,
  loss?: StateLeaseLoss,
): OStateLeaseError {
  return new OStateLeaseError(message, { code, cause, loss });
}

export function createOStateLeaseLostError(
  identity: {
    scope: string;
    key: string;
    leaseLabel?: string;
    renewalTimer?: { dueAt?: number; lateByMs: number };
  },
  cause?: unknown,
  loss?: StateLeaseLoss,
): OStateLeaseError {
  const timer = identity.renewalTimer;
  const lateByMs = timer
    ? Math.max(timer.lateByMs, timer.dueAt === undefined ? 0 : Date.now() - timer.dueAt)
    : 0;
  const diagnostic =
    loss?.reason === "expired" && lateByMs > 0 ? { ...loss, renewalTimerLateByMs: lateByMs } : loss;
  return new OStateLeaseError(
    `${identity.leaseLabel ?? "state lease"} ${identity.scope}/${identity.key} was lost${diagnostic ? ` (${formatStateLeaseLoss(diagnostic)})` : ""}; retry the operation`,
    { code: "AUROTRONE_STATE_LEASE_LOST", cause, loss: diagnostic },
  );
}

export function createOStateLeaseAbortError(
  signal: AbortSignal,
  label: string,
  leaseLabel: string,
): OStateLeaseError {
  return createOStateLeaseError(
    "AUROTRONE_STATE_LEASE_ABORTED",
    `${leaseLabel} ${label} was aborted`,
    signal.reason,
  );
}

export function resolveOStateLeaseOperationError(
  operationError: unknown,
  settledError: unknown,
  authorityError: unknown,
): unknown {
  if (!(authorityError instanceof Error)) {
    return settledError;
  }
  if (settledError !== operationError && authorityError instanceof OStateLeaseError) {
    const { code, message, loss } = authorityError;
    return createOStateLeaseError(code, message, settledError, loss);
  }
  return authorityError;
}
