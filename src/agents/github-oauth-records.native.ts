import { registerSecretValueForRedaction } from "../logging/secret-redaction-registry.js";
import { publishSecretStoreChange } from "../secrets/store/secret-store-changes.js";
import {
  deleteHiddenGitHubSecretInDatabase,
  readHiddenGitHubSecretInDatabase,
} from "../secrets/store/secret-store-hidden-github.kernel.js";
import { withExistingOStateDatabaseReadOnly } from "../state/o-state-db-readonly.js";
import { runOStateWriteTransaction } from "../state/o-state-db.js";
import { resolveOStateSqlitePath } from "../state/o-state-db.paths.js";
import {
  githubDeviceRecordName,
  githubOAuthRecordName,
  parseGitHubDeviceAuthorizationRecord,
} from "./github-oauth-records.js";

export function readGitHubDeviceAuthorizationRecordNative(requestId: string) {
  const name = githubDeviceRecordName(requestId);
  const raw = withExistingOStateDatabaseReadOnly(({ db }) =>
    readHiddenGitHubSecretInDatabase(db, name, Date.now()),
  );
  if (raw !== undefined) {
    registerSecretValueForRedaction(raw);
  }
  return parseGitHubDeviceAuthorizationRecord(raw, requestId);
}

function remove(name: string) {
  try {
    runOStateWriteTransaction(
      ({ db }) => deleteHiddenGitHubSecretInDatabase(db, name),
      undefined,
      { operationLabel: "secrets.store.delete-hidden-github" },
    );
  } finally {
    publishSecretStoreChange(resolveOStateSqlitePath(), [name]);
  }
}

export function deleteGitHubDeviceAuthorizationRecordNative(requestId: string): void {
  remove(githubDeviceRecordName(requestId));
}

export function deleteGitHubOAuthRecordNative(profileId: string): void {
  remove(githubOAuthRecordName(profileId));
}
