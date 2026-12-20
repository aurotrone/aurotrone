import { formatSqliteErrorCodeSuffix } from "../infra/sqlite-error-diagnostics.js";
import { AUROTRONE_SQLITE_BUSY_TIMEOUT_MS } from "./o-state-db-contract.js";

export type ODatabaseVerifyResult = {
  path: string;
  ok: boolean;
  error?: string;
  terminal?: boolean;
};

function formatVerifyError(error: unknown): string {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return `${message}${formatSqliteErrorCodeSuffix(error)}`;
}

export async function verifyODatabase(target: {
  path: string;
  label: string;
  check: "quick" | "full";
}): Promise<ODatabaseVerifyResult> {
  const [integrity, source] = await Promise.all([
    import("../infra/sqlite-integrity.js"),
    import("../infra/sqlite-source-handle.js"),
  ]);
  const failed = (error: unknown): ODatabaseVerifyResult => ({
    path: target.path,
    ok: false,
    error: formatVerifyError(error),
    terminal: error instanceof Error && integrity.isTerminalSqliteIntegrityError(error),
  });
  let result: ODatabaseVerifyResult = { path: target.path, ok: true };
  try {
    source.withSqliteSourceReadDatabase(target.path, "source", (reader) => {
      try {
        reader.exec(`PRAGMA busy_timeout = ${AUROTRONE_SQLITE_BUSY_TIMEOUT_MS}; BEGIN;`);
        integrity.assertSqliteIntegrity(reader, target.label, { check: target.check });
        reader.exec("ROLLBACK;");
      } catch (error) {
        result = failed(error);
      }
    });
  } catch (error) {
    if (result.ok) {
      result = failed(error);
    }
  }
  return result;
}

if (process.argv[2] === "--o-database-verify-sync" && process.argv[3]) {
  const pathname = process.argv[3];
  void verifyODatabase({ path: pathname, label: pathname, check: "full" })
    .then((result) => {
      process.exitCode = result.ok ? 0 : 1;
    })
    .catch(() => {
      process.exitCode = 1;
    });
}
