import type { OConfig } from "../config/types.o.js";
import type { SqliteSchemaIssue } from "../infra/sqlite-schema-contract.js";
import type { PreparedAgentDatabaseMigrationDiscovery } from "../infra/state-migrations.media-persistence-targets.js";
import type { AgentDatabaseAdmissionRefusal } from "./agent-database-admission.js";
import type { OSchemaVersions } from "./o-schema-versions.js";
import type { OStateSchemaReadAdmission } from "./o-state-db-contract.js";
import type { OExternalStateOwnership } from "./o-state-ownership.js";

export type AgentDatabasePreflightStats = {
  schemaProcessCount: number;
  schemaInspectionCount: number;
  schemaSnapshotCount: number;
  statePreflightMs?: number;
  agentPreflightMs?: number;
};

export type IncompatibleODatabase = {
  kind: "agent" | "state";
  path: string;
  agentId?: string;
  foundVersion: number;
  supportedVersion: number;
  writerAppVersion?: string;
  readerFloor?: number;
};

export type IndeterminateODatabase = {
  kind: "agent" | "state";
  path: string;
  reason: string;
  agentId?: string;
};

export type DeferredStateSchemaPublication = {
  kind: "state";
  path: string;
  foundVersion: number;
  contentVersion: number;
  runId?: string;
  publishAfterMs?: number | null;
  message: string;
};

export type ODatabaseSchemaPreflight = {
  incompatible: IncompatibleODatabase[];
  indeterminate: IndeterminateODatabase[];
  agentRefusals?: AgentDatabaseAdmissionRefusal[];
  pendingMigrations?: Omit<IncompatibleODatabase, "writerAppVersion">[];
  readReadyAgentPaths?: string[];
  deferredSchemaPublications?: DeferredStateSchemaPublication[];
};

export type OStateSchemaPreflightResult = {
  databasePath: string;
  foundVersion: number | null;
  contentVersion?: number;
  deferredPublication?: DeferredStateSchemaPublication;
  issues: SqliteSchemaIssue[];
  ownership: OExternalStateOwnership | null;
  reason?: string;
  requiresWrite: boolean;
  schema: "o.state-schema-preflight.v1";
  status: "exact" | "startup-repairable" | "migration-required" | "incompatible" | "indeterminate";
  targetVersion: number;
};

export type OAgentSchemaPreflightResult = Omit<
  OStateSchemaPreflightResult,
  "schema" | "ownership" | "status"
> & {
  schema: "o.agent-schema-preflight.v1";
  agentId: string;
  status: "exact" | "incompatible" | "indeterminate";
};

export type ODatabaseSchemaPreflightOperation =
  | "doctor"
  | "gateway-restart"
  | "gateway-startup";

export type StartupStateSchemaReader = () =>
  | ReturnType<
      typeof import("./o-agent-schema-inspection-worker.js").createAgentSchemaInspectionWorker
    >
  | undefined;

export type ODatabasePreflightOptions = {
  takeStateSchemaReader?: StartupStateSchemaReader;
  env: NodeJS.ProcessEnv;
  onAgentDatabaseChecked?: (candidates: number) => Promise<void>;
  onAgentDatabaseDiscovery?: (prepared: PreparedAgentDatabaseMigrationDiscovery) => void;
  onAgentInspection?: (stats: AgentDatabasePreflightStats) => void;
  onRegisteredAgentDatabases?: (targets: readonly { agentId: string; path: string }[]) => void;
  scope?: "state";
  inspectStateInPlace?: true;
  preferStateWalRead?: boolean;
  signal?: AbortSignal;
  preserveSourceArtifacts?: boolean;
  skipCorruptAgentStores?: boolean;
  supportedVersions?: OSchemaVersions;
  verifyCurrentSchemaShape?: boolean;
  requireStartupMigrationReadiness?: boolean;
  reuseStartupSchemaPreparation?: boolean;
  configuredAgentDatabaseTargets?:
    | readonly { agentId: string; path: string }[]
    | ((
        registeredDatabases: readonly { agentId: string; path: string }[],
      ) => readonly { agentId: string; path: string }[]);
  configuredAgentDatabaseCandidatePaths?: readonly string[];
  nativeAgentDatabaseOwners?: ReadonlyMap<string, string | undefined>;
  inspectHeldAgentDatabaseTargets?: readonly { agentId: string; path: string }[];
  agentAdmissionConfig?: OConfig;
  openStateSchemaReadAdmission?: OStateSchemaReadAdmission;
};

export type ODatabaseReadinessOptions = {
  takeStateSchemaReader?: StartupStateSchemaReader;
  env: NodeJS.ProcessEnv;
  onAgentInspection?: (stats: AgentDatabasePreflightStats) => void;
  onRegisteredAgentDatabases?: ODatabasePreflightOptions["onRegisteredAgentDatabases"];
} & (
  | {
      operation: "doctor";
      configuredAgentDatabaseTargets: readonly { agentId: string; path: string }[];
      config?: OConfig;
      onDeferredSchemaPublication?: (publication: DeferredStateSchemaPublication) => void;
      onVerified?: (schemas: ODatabaseSchemaPreflight) => void;
    }
  | { operation: "gateway-restart"; config?: OConfig }
  | { operation: "gateway-startup"; config: OConfig }
);
