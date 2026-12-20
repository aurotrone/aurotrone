import type { OAgentDatabaseIdentity } from "../../state/o-agent-db-identity.js";

export type SessionEntryReadSource = Readonly<{ agentId: string; path: string }>;

export type CapturedSessionEntryReadSource = SessionEntryReadSource &
  Readonly<{
    databaseIdentity: OAgentDatabaseIdentity;
    databaseBirthtime?: string;
  }>;

export type SessionIdentityEvidenceIdentity = {
  sessionId: string;
  sessionKey?: string;
};

export type SessionIdentityEvidenceResult =
  | { status: "current"; sessionKey: string }
  | { status: "absent" }
  | {
      status: "unknown";
      reason: "ambiguous" | "read-failed" | "row-invalid" | "schema-missing";
    };
