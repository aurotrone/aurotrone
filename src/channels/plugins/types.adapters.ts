import type { ReplyPayload } from "../../auto-reply/reply-payload.js";
import type { LegacyConfigRule } from "../../config/legacy.shared.js";
import type { SessionEntry } from "../../config/sessions/types.js";
import type { AgentBinding } from "../../config/types.agents.js";
import type { DmScope } from "../../config/types.base.js";
import type { OConfig } from "../../config/types.o.js";
import type { GroupToolPolicyConfig } from "../../config/types.tools.js";
import type {
  ChannelApprovalNativeRuntimeAdapter,
  ChannelApprovalNativeRuntimeAdapterAsync,
} from "../../infra/approval-handler-runtime-types.js";
import type { ChannelApprovalKind } from "../../infra/approval-types.js";
import type { ExecApprovalRequest, ExecApprovalResolved } from "../../infra/exec-approvals-core.js";
import type {
  PluginApprovalRequest,
  PluginApprovalResolved,
} from "../../infra/plugin-approvals.js";
import type { SystemAgentApprovalRequest } from "../../infra/system-agent-approvals.js";
import type { PluginServiceSchedulerV1 } from "../../plugins/service-scheduler.types.js";
import type { ResolvedAgentRoute } from "../../routing/resolve-route.js";
import type { RuntimeEnv } from "../../runtime.js";
import type { ResolverContext, SecretDefaults } from "../../secrets/runtime-shared.js";
import type { SecretTargetRegistryEntry } from "../../secrets/target-registry-types.js";
import type { SecurityAuditFinding } from "../../security/audit.types.js";
import type {
  ChannelApprovalNativeAdapter,
  ChannelApprovalNativeAdapterAsync,
} from "./approval-native.types.js";
import type { ChannelRuntimeSurface } from "./channel-runtime-surface.types.js";
import type { ConfigWriteTarget } from "./config-writes.js";
import type {
  ChannelAccountSnapshot,
  ChannelAccountState,
  ChannelDirectoryEntry,
  ChannelGroupContext,
  ChannelDirectToolPolicyContext,
  ChannelHeartbeatDeps,
  ChannelLegacyStateMigrationPlan,
  ChannelLogSink,
  ChannelSecurityContext,
  ChannelSecurityDmPolicy,
  ChannelStatusIssue,
} from "./types.core.js";
export type { ChannelSetupAdapter } from "./setup-adapter.types.js";
export type {
  ChannelOutboundAdapter,
  ChannelOutboundContext,
  ChannelOutboundPayloadContext,
  ChannelOutboundPayloadHint,
  ChannelOutboundTargetRef,
  ChannelDeliveryCapabilities,
} from "./outbound.types.js";
export type { ChannelPairingAdapter } from "./pairing.types.js";

type ChannelActionAvailabilityState =
  | { kind: "enabled" }
  | { kind: "disabled" }
  | { kind: "unsupported" };

type ChannelApprovalForwardTarget = {
  channel: string;
  to: string;
  accountId?: string | null;
  threadId?: string | number | null;
  source?: "session" | "target";
};

export type ChannelCapabilitiesDisplayLine = {
  text: string;
  tone?: "default" | "muted" | "success" | "warn" | "error";
};

export type ChannelCapabilitiesDiagnostics = {
  lines?: ChannelCapabilitiesDisplayLine[];
  details?: Record<string, unknown>;
};

export type ChannelAccountLinkState = "linked" | "not-linked" | "unknown";

export type ChannelConfigAdapter<ResolvedAccount> = {
  listAccountIds: (cfg: OConfig) => string[];
  resolveAccount: (cfg: OConfig, accountId?: string | null) => ResolvedAccount;
  resolveAccountAsync?: (
    cfg: OConfig,
    accountId?: string | null,
  ) => Promise<ResolvedAccount>;
  inspectAccount?: (cfg: OConfig, accountId?: string | null) => unknown;
  defaultAccountId?: (cfg: OConfig) => string;
  setAccountEnabled?: (params: {
    cfg: OConfig;
    accountId: string;
    enabled: boolean;
  }) => OConfig;
  deleteAccount?: (params: { cfg: OConfig; accountId: string }) => OConfig;
  isEnabled?: (account: ResolvedAccount, cfg: OConfig) => boolean;
  disabledReason?: (account: ResolvedAccount, cfg: OConfig) => string;
  isConfigured?: (account: ResolvedAccount, cfg: OConfig) => boolean | Promise<boolean>;
  isLinked?: (
    account: ResolvedAccount,
    cfg: OConfig,
  ) => ChannelAccountLinkState | Promise<ChannelAccountLinkState>;
  unconfiguredReason?: (account: ResolvedAccount, cfg: OConfig) => string;
  unlinkedReason?: (account: ResolvedAccount, cfg: OConfig) => string;
  describeAccount?: (account: ResolvedAccount, cfg: OConfig) => ChannelAccountSnapshot;
  describeAccountAsync?: (
    account: ResolvedAccount,
    cfg: OConfig,
  ) => Promise<ChannelAccountSnapshot>;
  resolveAllowFrom?: (params: {
    cfg: OConfig;
    accountId?: string | null;
  }) => Array<string | number> | undefined;
  resolveAllowFromAsync?: (params: {
    cfg: OConfig;
    accountId?: string | null;
  }) => Promise<Array<string | number> | undefined>;
  formatAllowFrom?: (params: {
    cfg: OConfig;
    accountId?: string | null;
    allowFrom: Array<string | number>;
  }) => string[];
  hasConfiguredState?: (params: { cfg: OConfig; env?: NodeJS.ProcessEnv }) => boolean;
  hasConfiguredStateAsync?: (params: {
    cfg: OConfig;
    env?: NodeJS.ProcessEnv;
  }) => Promise<boolean>;
  hasPersistedAuthState?: (params: { cfg: OConfig; env?: NodeJS.ProcessEnv }) => boolean;
  resolveDefaultTo?: (params: {
    cfg: OConfig;
    accountId?: string | null;
  }) => string | undefined;
};

export type ChannelSecretsAdapter = {
  secretTargetRegistryEntries?: readonly SecretTargetRegistryEntry[];
  unsupportedSecretRefSurfacePatterns?: readonly string[];
  collectUnsupportedSecretRefConfigCandidates?: (raw: unknown) => Array<{
    path: string;
    value: unknown;
  }>;
  collectRuntimeConfigAssignments?: (params: {
    config: OConfig;
    defaults: SecretDefaults | undefined;
    context: ResolverContext;
  }) => void;
};

export type ChannelGroupAdapter = {
  resolveRequireMention?: (params: ChannelGroupContext) => boolean | undefined;
  resolveToolPolicy?: (params: ChannelGroupContext) => GroupToolPolicyConfig | undefined;
};
export type ChannelStatusAdapter<ResolvedAccount, Probe = unknown, Audit = unknown> = {
  defaultRuntime?: ChannelAccountSnapshot;
  buildChannelSummary?: (params: {
    account: ResolvedAccount;
    cfg: OConfig;
    defaultAccountId: string;
    snapshot: ChannelAccountSnapshot;
  }) => Record<string, unknown> | Promise<Record<string, unknown>>;
  probeAccount?: (params: {
    account: ResolvedAccount;
    timeoutMs: number;
    cfg: OConfig;
  }) => Promise<Probe>;
  formatCapabilitiesProbe?: (params: { probe: Probe }) => ChannelCapabilitiesDisplayLine[];
  auditAccount?: (params: {
    account: ResolvedAccount;
    timeoutMs: number;
    cfg: OConfig;
    probe?: Probe;
  }) => Promise<Audit>;
  buildCapabilitiesDiagnostics?: (params: {
    account: ResolvedAccount;
    timeoutMs: number;
    cfg: OConfig;
    probe?: Probe;
    audit?: Audit;
    target?: string;
  }) => Promise<ChannelCapabilitiesDiagnostics | undefined>;
  buildAccountSnapshot?: (params: {
    account: ResolvedAccount;
    cfg: OConfig;
    runtime?: ChannelAccountSnapshot;
    probe?: Probe;
    audit?: Audit;
  }) => ChannelAccountSnapshot | Promise<ChannelAccountSnapshot>;
  logSelfId?: (params: {
    account: ResolvedAccount;
    cfg: OConfig;
    runtime: RuntimeEnv;
    includeChannelPrefix?: boolean;
  }) => void;
  resolveAccountState?: (params: {
    account: ResolvedAccount;
    cfg: OConfig;
    configured: boolean;
    enabled: boolean;
  }) => ChannelAccountState;
  collectStatusIssues?: (accounts: ChannelAccountSnapshot[]) => ChannelStatusIssue[];
};

export type ChannelGatewayContext<ResolvedAccount = unknown> = {
  cfg: OConfig;
  accountId: string;
  account: ResolvedAccount;
  runtime: RuntimeEnv;
  abortSignal: AbortSignal;
  scheduler?: PluginServiceSchedulerV1;
  log?: ChannelLogSink;
  getStatus: () => ChannelAccountSnapshot;
  setStatus: (next: ChannelAccountSnapshot) => void;
  invalidateDirectoryCache?: () => void;
  /** @since Plugin SDK 2026.2.19 */
  channelRuntime?: ChannelRuntimeSurface;
};

export type ChannelGatewayContextV2<ResolvedAccount = unknown> =
  ChannelGatewayContext<ResolvedAccount> & { scheduler: PluginServiceSchedulerV1 };

export type ChannelGatewayAdapter<ResolvedAccount = unknown> = {
  apiVersion?: 1;
  startAccount?: (ctx: ChannelGatewayContext<ResolvedAccount>) => Promise<unknown>;
  stopAccount?: (ctx: ChannelGatewayContext<ResolvedAccount>) => Promise<void>;
  resolveGatewayAuthBypassPaths?: (params: { cfg: OConfig }) => string[];
  loginWithQrStart?: (params: {
    accountId?: string;
    assertCredentialPersistenceCurrent?: () => void;
    force?: boolean;
    timeoutMs?: number;
    verbose?: boolean;
  }) => Promise<{
    qrDataUrl?: string;
    message: string;
    connected?: boolean;
    sessionKey?: string;
  }>;
  loginWithQrWait?: (params: {
    accountId?: string;
    sessionKey?: string;
    timeoutMs?: number;
    currentQrDataUrl?: string;
  }) => Promise<{
    connected: boolean;
    message: string;
    qrDataUrl?: string;
  }>;
  logoutAccount?: (ctx: {
    cfg: OConfig;
    accountId: string;
    account: ResolvedAccount;
    runtime: RuntimeEnv;
    log?: ChannelLogSink;
  }) => Promise<{
    cleared: boolean;
    loggedOut?: boolean;
    [key: string]: unknown;
  }>;
};

export type ChannelGatewayAdapterV2<ResolvedAccount = unknown> = Omit<
  ChannelGatewayAdapter<ResolvedAccount>,
  "apiVersion" | "startAccount" | "stopAccount"
> & {
  apiVersion: 2;
  startAccount?: (ctx: ChannelGatewayContextV2<ResolvedAccount>) => Promise<unknown>;
  stopAccount?: (ctx: ChannelGatewayContextV2<ResolvedAccount>) => Promise<void>;
};

export type ChannelAuthAdapter = {
  login?: (params: {
    cfg: OConfig;
    accountId?: string | null;
    runtime: RuntimeEnv;
    verbose?: boolean;
    channelInput?: string | null;
  }) => Promise<void>;
};

export type ChannelHeartbeatAdapter = {
  checkReady?: (params: {
    cfg: OConfig;
    accountId?: string | null;
    deps?: ChannelHeartbeatDeps;
  }) => Promise<{ ok: boolean; reason: string }>;
  sendTyping?: (params: {
    cfg: OConfig;
    to: string;
    accountId?: string | null;
    threadId?: string | number | null;
    deps?: ChannelHeartbeatDeps;
  }) => Promise<void> | void;
  sendTypingGuarded?: (params: {
    cfg: OConfig;
    to: string;
    accountId?: string | null;
    threadId?: string | number | null;
    signal: AbortSignal;
    assertPlatformSendAuthorized: () => void;
  }) => Promise<void> | void;
  clearTyping?: NonNullable<ChannelHeartbeatAdapter["sendTyping"]>;
};

type ChannelDirectoryListParams = {
  cfg: OConfig;
  accountId?: string | null;
  query?: string | null;
  limit?: number | null;
  runtime: RuntimeEnv;
};

export type ChannelDirectoryAdapter = {
  self?: (params: {
    cfg: OConfig;
    accountId?: string | null;
    runtime: RuntimeEnv;
  }) => Promise<ChannelDirectoryEntry | null>;
  listPeers?: (params: ChannelDirectoryListParams) => Promise<ChannelDirectoryEntry[]>;
  listPeersLive?: (params: ChannelDirectoryListParams) => Promise<ChannelDirectoryEntry[]>;
  listGroups?: (params: ChannelDirectoryListParams) => Promise<ChannelDirectoryEntry[]>;
  listGroupsLive?: (params: ChannelDirectoryListParams) => Promise<ChannelDirectoryEntry[]>;
  listGroupMembers?: (params: {
    cfg: OConfig;
    accountId?: string | null;
    groupId: string;
    limit?: number | null;
    runtime: RuntimeEnv;
  }) => Promise<ChannelDirectoryEntry[]>;
};

export type ChannelResolveKind = "user" | "group";

export type ChannelResolveResult = {
  input: string;
  resolved: boolean;
  id?: string;
  name?: string;
  note?: string;
};

export type ChannelResolverAdapter = {
  resolveTargets: (params: {
    cfg: OConfig;
    accountId?: string | null;
    inputs: string[];
    kind: ChannelResolveKind;
    runtime: RuntimeEnv;
  }) => Promise<ChannelResolveResult[]>;
};

export type ChannelElevatedAdapter = {
  allowFromFallback?: (params: {
    cfg: OConfig;
    accountId?: string | null;
  }) => Array<string | number> | undefined;
};

export type ChannelCommandAdapter = {
  enforceOwnerForCommands?: boolean;
  skipWhenConfigEmpty?: boolean;
  nativeCommandsAutoEnabled?: boolean;
  nativeSkillsAutoEnabled?: boolean;
  preferSenderE164ForCommands?: boolean;
  resolveOwnerComparisonKey?: (identity: string) => string | undefined;
  resolveNativeCommandName?: (params: {
    commandKey: string;
    defaultName: string;
  }) => string | undefined;
  buildCommandsListChannelData?: (params: {
    currentPage: number;
    totalPages: number;
    agentId?: string;
  }) => ReplyPayload["channelData"] | null;
  buildModelsMenuChannelData?: (params: {
    providers: Array<{ id: string; name?: string; count: number }>;
  }) => ReplyPayload["channelData"] | null;
  buildModelsProviderChannelData?: NonNullable<ChannelCommandAdapter["buildModelsMenuChannelData"]>;
  buildModelsAddProviderChannelData?: (params: {
    providers: Array<{ id: string }>;
  }) => ReplyPayload["channelData"] | null;
  buildModelsListChannelData?: (params: {
    provider: string;
    models: readonly string[];
    currentModel?: string;
    currentPage: number;
    totalPages: number;
    pageSize?: number;
    modelNames?: ReadonlyMap<string, string>;
  }) => ReplyPayload["channelData"] | null;
  buildModelBrowseChannelData?: () => ReplyPayload["channelData"] | null;
};

export type ChannelDoctorConfigMutation = {
  config: OConfig;
  changes: string[];
  warnings?: string[];
  historicalWebhookAccountIds?: readonly (string | undefined)[] | null;
};

export type ChannelDoctorLegacyConfigRule = LegacyConfigRule;

export type ChannelDoctorSequenceResult = {
  changeNotes: string[];
  infoNotes?: string[];
  warningNotes: string[];
};

export type ChannelDoctorEmptyAllowlistAccountContext = {
  account: Record<string, unknown>;
  channelName: string;
  dmPolicy?: string;
  effectiveAllowFrom?: Array<string | number>;
  parent?: Record<string, unknown>;
  prefix: string;
};

export type ChannelDoctorAdapter = {
  dmAllowFromMode?: "topOnly" | "topOrNested" | "nestedOnly";
  groupModel?: "sender" | "route" | "hybrid";
  groupAllowFromFallbackToAllowFrom?: boolean;
  warnOnEmptyGroupSenderAllowlist?: boolean;
  legacyConfigRules?: LegacyConfigRule[];
  normalizeCompatibilityConfig?: (params: { cfg: OConfig }) => ChannelDoctorConfigMutation;
  collectPreviewWarnings?: (params: {
    cfg: OConfig;
    doctorFixCommand: string;
    env?: NodeJS.ProcessEnv;
  }) => string[] | Promise<string[]>;
  collectMutableAllowlistWarnings?: (params: {
    cfg: OConfig;
  }) => string[] | Promise<string[]>;
  repairConfig?: (params: {
    /** Collect an operator-entered value during interactive repair only. */
    requestText?: (message: string) => Promise<string | undefined>;
    cfg: OConfig;
    doctorFixCommand: string;
    env?: NodeJS.ProcessEnv;
  }) => ChannelDoctorConfigMutation | Promise<ChannelDoctorConfigMutation>;
  runConfigSequence?: (params: {
    cfg: OConfig;
    env: NodeJS.ProcessEnv;
    shouldRepair: boolean;
  }) => ChannelDoctorSequenceResult | Promise<ChannelDoctorSequenceResult>;
  cleanStaleConfig?: (params: {
    cfg: OConfig;
  }) => ChannelDoctorConfigMutation | Promise<ChannelDoctorConfigMutation>;
  collectEmptyAllowlistExtraWarnings?: (
    params: ChannelDoctorEmptyAllowlistAccountContext,
  ) => string[];
  shouldSkipDefaultEmptyGroupAllowlistWarning?: (
    params: ChannelDoctorEmptyAllowlistAccountContext,
  ) => boolean;
};

export type ChannelLifecycleAdapter = {
  onAccountConfigChanged?: (params: {
    prevCfg: OConfig;
    nextCfg: OConfig;
    accountId: string;
    runtime: RuntimeEnv;
  }) => Promise<void> | void;
  onAccountRemoved?: (params: {
    prevCfg: OConfig;
    accountId: string;
    runtime: RuntimeEnv;
  }) => Promise<void> | void;
  runStartupMaintenance?: (params: {
    cfg: OConfig;
    env?: NodeJS.ProcessEnv;
    log: {
      info?: (message: string) => void;
      warn?: (message: string) => void;
    };
    trigger?: string;
    logPrefix?: string;
  }) => Promise<void> | void;
  /**
   * @deprecated Export stateMigrations from the plugin doctor contract instead.
   * Removal plan: remove the lifecycle adapter after the 2027.1 external-plugin migration window.
   */
  detectLegacyStateMigrations?: (params: {
    cfg: OConfig;
    env: NodeJS.ProcessEnv;
    stateDir: string;
    oauthDir: string;
  }) => ChannelLegacyStateMigrationPlan[] | Promise<ChannelLegacyStateMigrationPlan[]>;
};

type ChannelApprovalForwardingFallbackParams = {
  cfg: OConfig;
  approvalKind: ChannelApprovalKind;
  target: ChannelApprovalForwardTarget;
  request: ExecApprovalRequest | PluginApprovalRequest | SystemAgentApprovalRequest;
};

export type {
  ChannelApprovalNativeAdapter,
  ChannelApprovalNativeAdapterAsync,
} from "./approval-native.types.js";

type ChannelApprovalRenderHandlers<Request, Resolved> = {
  buildPendingPayload?: (params: {
    cfg: OConfig;
    request: Request;
    target: ChannelApprovalForwardTarget;
    nowMs: number;
  }) => ReplyPayload | null;
  buildResolvedPayload?: (params: {
    cfg: OConfig;
    resolved: Resolved;
    target: ChannelApprovalForwardTarget;
  }) => ReplyPayload | null;
};

export type ChannelApprovalAdapter = {
  delivery?: {
    hasConfiguredDmRoute?: (params: { cfg: OConfig }) => boolean;
    hasConfiguredDmRouteAsync?: (params: { cfg: OConfig }) => Promise<boolean>;
    shouldBlockForwardingFallback?: (params: ChannelApprovalForwardingFallbackParams) => boolean;
    shouldSuppressForwardingFallback?: (params: ChannelApprovalForwardingFallbackParams) => boolean;
    shouldSuppressForwardingFallbackAsync?: (
      params: ChannelApprovalForwardingFallbackParams,
    ) => Promise<boolean>;
  };
  nativeRuntime?: ChannelApprovalNativeRuntimeAdapter;
  nativeRuntimeAsync?: ChannelApprovalNativeRuntimeAdapterAsync;
  render?: {
    exec?: ChannelApprovalRenderHandlers<ExecApprovalRequest, ExecApprovalResolved>;
    plugin?: ChannelApprovalRenderHandlers<PluginApprovalRequest, PluginApprovalResolved>;
  };
  native?: ChannelApprovalNativeAdapter;
  nativeAsync?: ChannelApprovalNativeAdapterAsync;
  describeExecApprovalSetup?: (params: {
    channel: string;
    channelLabel: string;
    accountId?: string;
  }) => string | null | undefined;
  describePluginApprovalSetup?: NonNullable<ChannelApprovalAdapter["describeExecApprovalSetup"]>;
};

export type ChannelApprovalCapability = ChannelApprovalAdapter & {
  supportsScopedPluginApprovalApprovers?: true;
  /** @deprecated Prefer authorizeActorActionAsync for worker-owned approval routing. */
  authorizeActorAction?: (params: {
    cfg: OConfig;
    accountId?: string | null;
    senderId?: string | null;
    action: "approve";
    approvalKind: ChannelApprovalKind;
    conversationId?: string;
    request?: ExecApprovalRequest | PluginApprovalRequest | SystemAgentApprovalRequest;
  }) => {
    authorized: boolean;
    reason?: string;
  };
  authorizeActorActionAsync?: (
    params: Parameters<NonNullable<ChannelApprovalCapability["authorizeActorAction"]>>[0] & {
      sessionDelivery?: Pick<SessionEntry, "sessionId" | "updatedAt" | "delivery"> | null;
    },
  ) => Promise<ReturnType<NonNullable<ChannelApprovalCapability["authorizeActorAction"]>>>;
  resolveReviewerSenderId?: (params: {
    cfg: OConfig;
    accountId?: string | null;
    senderId?: string | null;
    spaceId?: string | null;
  }) => string | undefined;
  getActionAvailabilityState?: (params: {
    cfg: OConfig;
    accountId?: string | null;
    action: "approve";
    approvalKind?: ChannelApprovalKind;
    request?: PluginApprovalRequest;
  }) => ChannelActionAvailabilityState;
  getActionAvailabilityStateAsync?: (
    params: Parameters<NonNullable<ChannelApprovalCapability["getActionAvailabilityState"]>>[0] & {
      sessionDelivery?: Pick<SessionEntry, "sessionId" | "updatedAt" | "delivery"> | null;
    },
  ) => Promise<ChannelActionAvailabilityState>;
  getExecInitiatingSurfaceState?: (params: {
    cfg: OConfig;
    accountId?: string | null;
    action: "approve";
  }) => ChannelActionAvailabilityState;
  getExecInitiatingSurfaceStateAsync?: (params: {
    cfg: OConfig;
    accountId?: string | null;
    action: "approve";
  }) => Promise<ChannelActionAvailabilityState>;
  resolveApproveCommandBehavior?: (params: {
    cfg: OConfig;
    accountId?: string | null;
    senderId?: string | null;
    approvalKind: ChannelApprovalKind;
  }) => { kind: "allow" } | { kind: "ignore" } | { kind: "reply"; text: string } | undefined;
};

type ChannelAllowlistConfigEditResult =
  | { kind: "ok"; changed: boolean; pathLabel: string; writeTarget: ConfigWriteTarget }
  | { kind: "invalid-entry" };

type ChannelAllowlistConfig = {
  dmAllowFrom?: Array<string | number>;
  groupAllowFrom?: Array<string | number>;
  dmPolicy?: string;
  groupPolicy?: string;
  groupOverrides?: Array<{ label: string; entries: Array<string | number> }>;
};

export type ChannelAllowlistAdapter = {
  applyConfigEdit?: (params: {
    cfg: OConfig;
    parsedConfig: Record<string, unknown>;
    accountId?: string | null;
    scope: "dm" | "group";
    action: "add" | "remove";
    entry: string;
  }) => ChannelAllowlistConfigEditResult | Promise<ChannelAllowlistConfigEditResult> | null;
  readConfig?: (params: {
    cfg: OConfig;
    accountId?: string | null;
  }) => ChannelAllowlistConfig | Promise<ChannelAllowlistConfig>;
  resolveNames?: (params: {
    cfg: OConfig;
    accountId?: string | null;
    scope: "dm" | "group";
    entries: string[];
  }) =>
    | Array<{ input: string; resolved: boolean; name?: string | null }>
    | Promise<Array<{ input: string; resolved: boolean; name?: string | null }>>;
  supportsScope?: (params: { scope: "dm" | "group" | "all" }) => boolean;
};

export type ChannelConfiguredBindingConversationRef = {
  conversationId: string;
  parentConversationId?: string;
};

export type ChannelConfiguredBindingMatch = ChannelConfiguredBindingConversationRef & {
  matchPriority?: number;
};

export type ChannelCommandConversationContext = {
  accountId: string;
  threadId?: string;
  threadParentId?: string;
  senderId?: string;
  sessionKey?: string;
  parentSessionKey?: string;
  from?: string;
  chatType?: string;
  originatingTo?: string;
  commandTo?: string;
  fallbackTo?: string;
};

export type ChannelConfiguredBindingProvider = {
  selfParentConversationByDefault?: boolean;
  compileConfiguredBinding: (params: {
    binding: AgentBinding;
    conversationId: string;
  }) => ChannelConfiguredBindingConversationRef | null;
  matchInboundConversation: (params: {
    binding: AgentBinding;
    compiledBinding: ChannelConfiguredBindingConversationRef;
    conversationId: string;
    parentConversationId?: string;
  }) => ChannelConfiguredBindingMatch | null;
  resolveCommandConversation?: (
    params: ChannelCommandConversationContext,
  ) => ChannelConfiguredBindingConversationRef | null;
};

export type { ChannelConversationBindingSupport } from "./types.conversation-bindings.js";

type ChannelSecurityDmRouteContext<ResolvedAccount> = ChannelSecurityContext<ResolvedAccount> & {
  accountId: string;
  principalId?: string;
};

export type ChannelSecurityAdapter<ResolvedAccount = unknown> = {
  resolveOpenGroupAccess?: (
    ctx: ChannelSecurityContext<ResolvedAccount>,
  ) => { detail: string; remediation: string } | null;
  resolveDirectToolPolicy?: (
    ctx: ChannelDirectToolPolicyContext,
  ) => GroupToolPolicyConfig | undefined;
  applyConfigFixes?: (params: {
    cfg: OConfig;
    env: NodeJS.ProcessEnv;
  }) => ChannelDoctorConfigMutation | Promise<ChannelDoctorConfigMutation>;
  resolveDmPolicy?: (
    ctx: ChannelSecurityContext<ResolvedAccount>,
  ) => ChannelSecurityDmPolicy | null;
  resolveDmPolicyAsync?: (
    ctx: ChannelSecurityContext<ResolvedAccount>,
  ) => Promise<ChannelSecurityDmPolicy | null>;
  dmRouting?: {
    resolveDmScope?: (ctx: ChannelSecurityDmRouteContext<ResolvedAccount>) => DmScope | undefined;
    resolveDmRoute?: (
      ctx: ChannelSecurityDmRouteContext<ResolvedAccount> & { route: ResolvedAgentRoute },
    ) => { kind: "core" | "isolated" } | { sessionKey: string } | undefined;
  };
  collectWarnings?: (
    ctx: ChannelSecurityContext<ResolvedAccount>,
  ) => Promise<Array<string | SecurityAuditFinding>> | Array<string | SecurityAuditFinding>;
  collectAuditFindings?: (
    ctx: ChannelSecurityContext<ResolvedAccount> & {
      sourceConfig: OConfig;
      orderedAccountIds: string[];
      hasExplicitAccountPath: boolean;
    },
  ) => Promise<SecurityAuditFinding[]> | SecurityAuditFinding[];
};
