import { resolveGlobalSingleton } from "../shared/global-singleton.js";

export type ODatabaseKind = "agent" | "state";
export type ODatabaseQuarantine = {
  kind: ODatabaseKind;
  quarantinedAt: number;
  reason: string;
};

export const DATABASE_QUARANTINE_READ_CLEANUP_ERROR_NAME = "OQuarantineReadCleanupError";

export const OQuarantineReadCleanupError = resolveGlobalSingleton(
  Symbol.for("o.quarantineReadCleanupError"),
  () =>
    class QuarantineReadCleanupError extends AggregateError {
      constructor(
        errors: unknown[],
        readonly quarantine?: ODatabaseQuarantine,
      ) {
        super(errors, "Aurotrone quarantine reader cleanup failed.", { cause: errors[0] });
        this.name = DATABASE_QUARANTINE_READ_CLEANUP_ERROR_NAME;
      }
    },
);
export type OQuarantineReadCleanupError = InstanceType<
  typeof OQuarantineReadCleanupError
>;
