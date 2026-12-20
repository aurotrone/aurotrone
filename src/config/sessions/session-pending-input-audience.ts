import { asOptionalRecord } from "@aurotrone/normalization-core/record-coerce";
import { expressionBuilder } from "kysely";
import { jsonPathValue } from "../../infra/database-engine/json-values.js";
import type { DB } from "../../state/o-agent-db.generated.js";
import type { OAgentDatabase } from "../../state/o-agent-db.js";
import { parseSessionPendingInputMessage } from "./session-pending-input-value.js";
import type { SessionPendingInput } from "./session-pending-input.types.js";

export type PendingInputAudience = { profileId: string; revokedOnly?: true };

export function markParticipationRevokedMessageJson(messageJson: string): string {
  const message = parseSessionPendingInputMessage(messageJson);
  return JSON.stringify({
    ...message,
    __o: { ...asOptionalRecord(message["__o"]), participationRevoked: true },
  });
}

export function pendingInputAudienceEligibility(
  database: Pick<OAgentDatabase, "db">,
  audience: PendingInputAudience,
) {
  const eb = expressionBuilder<Pick<DB, "session_pending_inputs">, "session_pending_inputs">();
  const own = eb(
    jsonPathValue(
      database.db,
      eb.ref("message_json"),
      eb.val("$.__o.requesterOrigin.operatorProfileId"),
    ),
    "=",
    audience.profileId,
  );
  const shared = eb(
    jsonPathValue(database.db, eb.ref("message_json"), eb.val("$.__o.participationRevoked")),
    "is",
    null,
  );
  return audience.revokedOnly
    ? eb.and([eb("state", "=", "cancelled"), eb("end_cause", "=", "revoked"), own])
    : eb.or([eb("end_cause", "is", null), eb("end_cause", "!=", "revoked"), shared, own]);
}

export function isPendingInputVisibleToProfile(
  input: Pick<SessionPendingInput, "endCause" | "message">,
  profileId: string | undefined,
) {
  const metadata = asOptionalRecord(input.message["__o"]);
  return (
    input.endCause !== "revoked" ||
    metadata?.participationRevoked !== true ||
    (Boolean(profileId) &&
      asOptionalRecord(metadata.requesterOrigin)?.operatorProfileId === profileId)
  );
}
