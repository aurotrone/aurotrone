import { withSqliteReadOnlyInspection } from "o/plugin-sdk/sqlite-runtime";
import {
  executeSqliteQueryTakeFirstSync,
  getNodeSqliteKysely,
} from "../../../../../src/infra/kysely-sync.js";
import type { DB } from "../../../../../src/state/o-state-db.generated.js";
import { resolveOStateSqlitePath } from "../../../../../src/state/o-state-db.paths.js";

export function publicationProcessReceipt(env: NodeJS.ProcessEnv, requestId: string) {
  return withSqliteReadOnlyInspection(resolveOStateSqlitePath(env), (database) =>
    executeSqliteQueryTakeFirstSync(
      database,
      getNodeSqliteKysely<DB>(database)
        .selectFrom("github_repository_publication_requests")
        .select([
          "request_id",
          "request_digest",
          "checkpoint_ref",
          "checkpoint_digest",
          "source_head_commit",
          "source_index_tree",
          "workspace_tree",
          "status",
          "requester_authority_json",
          "head_commit",
          "branch",
          "error_code",
          "next_action",
        ])
        .where("request_id", "=", requestId),
    ),
  );
}
