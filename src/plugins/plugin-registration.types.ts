import type { IncomingMessage, ServerResponse } from "node:http";
import type { Duplex } from "node:stream";
import type { Result } from "@aurotrone/normalization-core/result";
import type { Command } from "commander";
import type { MessageReceipt } from "../channels/message/types.js";
import type { OConfig } from "../config/types.o.js";
import type { ApprovalScope } from "../infra/approval-scope.js";
import type { InternalDiagnosticEventInterest } from "../infra/diagnostic-event-listener-presence.js";
import type {
  DiagnosticEventPrivateData,
  DiagnosticEventInput,
  DiagnosticEventMetadata,
  DiagnosticEventPayload,
} from "../infra/diagnostic-events.js";
import type { DiagnosticTracePropagationBridge as DiagnosticTracePropagationBridgeContract } from "../infra/diagnostic-trace-propagation.js";
import type { SecurityAuditFinding } from "../security/audit.types.js";
import type { DeliveryContext } from "../utils/delivery-context.types.js";
import type { PluginLogger } from "./logger-types.js";
import type { PluginManifestCliCommand } from "./manifest-types.js";
import type { PluginServiceSchedulerV1 } from "./service-scheduler.types.js";
import type { OPluginNodeWorkspace } from "./types.node-host.js";

export type { PluginServiceSchedulerV1 } from "./service-scheduler.types.js";

export type PluginInteractiveRegistration<
  TContext = unknown,
  TChannel extends string = string,
  TResult = {
    handled?: boolean;
  } | void,
> = {
  channel: TChannel;
  namespace: string;
  handler: (ctx: TContext) => Promise<TResult> | TResult;
};

export type PluginInteractiveHandlerRegistration = PluginInteractiveRegistration;

export type OPluginHttpRouteAuth = "gateway" | "plugin";
export type OPluginHttpRouteMatch = "exact" | "prefix";
export type OPluginGatewayRuntimeScopeSurface = "write-default" | "trusted-operator";

export type OPluginHttpRouteHandler = (
  req: IncomingMessage,
  res: ServerResponse,
) => Promise<boolean | void> | boolean | void;

export type OPluginHttpRouteUpgradeHandler = (
  req: IncomingMessage,
  socket: Duplex,
  head: Buffer,
) => Promise<boolean | void> | boolean | void;

export type OPluginHttpRouteParams = {
  path: string;
  handler: OPluginHttpRouteHandler;
  handleUpgrade?: OPluginHttpRouteUpgradeHandler;
  auth: OPluginHttpRouteAuth;
  match?: OPluginHttpRouteMatch;
  gatewayRuntimeScopeSurface?: OPluginGatewayRuntimeScopeSurface;
  nodeCapability?: {
    surface: string;
    ttlMs?: number;
  };
  replaceExisting?: boolean;
};

export type WidgetPresenterContext = Readonly<{
  messageChannel?: string;
  accountId?: string;
  deliveryContext?: Readonly<DeliveryContext>;
  nativeChannelId?: string;
  currentChannelId?: string;
  currentMessagingTarget?: string;
  currentMessageId?: string;
  sessionKey?: string;
}>;

export type WidgetPresenterDocument = Readonly<{
  kind: "html";
  html: string;
  source: string;
  hostedUrl?: string;
}>;

export type WidgetPresentationError =
  | { code: "no_eligible_node"; message: string }
  | { code: "node_error"; message: string; nodeId?: string }
  | { code: "unavailable"; message: string }
  | { code: "presentation_error"; message: string };

export type WidgetPresentationSuccess =
  | { kind: "node"; nodeId: string; nodeName?: string }
  | {
      kind: "message";
      receipt: MessageReceipt;
      updated?: boolean;
      notes?: readonly string[];
    };

export type WidgetPresenter = {
  description: string;
  availability: (
    context: WidgetPresenterContext,
  ) => Promise<Result<{ available: true }, WidgetPresentationError>>;
  present: (params: {
    document: WidgetPresenterDocument;
    title: string;
    name: string;
    state?: string;
    context: WidgetPresenterContext;
  }) => Promise<Result<WidgetPresentationSuccess, WidgetPresentationError>>;
} & (
  | {
      target: "node_panel";
      match?: never;
      capabilities?: never;
    }
  | {
      target: "current_channel";
      match: (context: WidgetPresenterContext) => boolean;
      capabilities: Readonly<{
        sourceKinds: readonly string[];
        maxSourceBytes?: number;
        authoringGuidance?: string;
        state?: Readonly<{ maxBytes: number; description: string }>;
      }>;
    }
);

export type OPluginCliContext = {
  program: Command;
  parentPath: readonly string[];
  config: OConfig;
  workspaceDir?: string;
  logger: PluginLogger;
};

export type OPluginCliRegistrar = (ctx: OPluginCliContext) => void | Promise<void>;

type OPluginCliCommandDescriptor = PluginManifestCliCommand;

export type OPluginCliRootCommandDescriptor = OPluginCliCommandDescriptor & {
  machineOutput?: (params: { argv: readonly string[]; stdoutIsTTY: boolean }) => boolean;
};

export type OPluginCliRegistrationOptions =
  | {
      parentPath?: readonly [];
      commands?: readonly string[];
      descriptors?: readonly OPluginCliRootCommandDescriptor[];
    }
  | {
      parentPath?: readonly string[];
      commands?: readonly string[];
      descriptors?: readonly OPluginCliCommandDescriptor[];
    };

export type OPluginNodeCliFeatureOptions = {
  commands?: string[];
  descriptors?: OPluginCliCommandDescriptor[];
};

export type OPluginReloadRegistration = {
  restartPrefixes?: string[];
  hotPrefixes?: string[];
  noopPrefixes?: string[];
};

export type {
  OPluginNodeHostCommand,
  OPluginNodeHostCommandAvailabilityContext,
  OPluginNodeHostCommandIo,
} from "./types.node-host.js";

export type OPluginNodeInvokeTransportResult =
  | {
      ok: true;
      payload?: unknown;
      payloadJSON?: string | null;
    }
  | {
      ok: false;
      code?: string;
      message: string;
      details?: Record<string, unknown>;
    };

type OPluginNodeInvokeApprovalDecision = "allow-once" | "allow-always" | "deny";

export type OPluginNodeInvokePolicyContext = {
  runId?: string;
  toolCallId?: string;
  nodeId: string;
  command: string;
  params: unknown;
  timeoutMs?: number;
  idempotencyKey?: string;
  config: OConfig;
  pluginConfig?: Record<string, unknown>;
  node?: {
    nodeId: string;
    displayName?: string;
    platform?: string;
    deviceFamily?: string;
    caps?: string[];
    commands?: string[];
  };
  client?: {
    connId?: string;
    scopes?: string[];
  } | null;
  risk?: {
    level: "ordinary" | "high";
    family: string;
  };
  approvals?: {
    request: (input: {
      title: string;
      description: string;
      scope?: ApprovalScope;
      severity?: "info" | "warning" | "critical";
      toolName?: string;
      toolCallId?: string;
      agentId?: string;
      sessionKey?: string;
      allowedDecisions?: readonly OPluginNodeInvokeApprovalDecision[];
      timeoutMs?: number;
    }) => Promise<{
      id?: string;
      decision?: OPluginNodeInvokeApprovalDecision | null;
      reviewerId?: string;
    }>;
  };
  invokeNodeWithSessionFull?: (input: {
    workspace: OPluginNodeWorkspace;
    createParams: () => unknown;
  }) => Promise<OPluginNodeInvokeTransportResult | undefined>;
  invokeNode: (input?: {
    params?: unknown;
    workspace?: OPluginNodeWorkspace;
    timeoutMs?: number;
    idempotencyKey?: string;
  }) => Promise<OPluginNodeInvokeTransportResult>;
};

export type OPluginNodeInvokePolicyResult =
  | Extract<OPluginNodeInvokeTransportResult, { ok: true }>
  | (Extract<OPluginNodeInvokeTransportResult, { ok: false }> & {
      unavailable?: boolean;
    });

export type OPluginNodeInvokePolicy = {
  commands: string[];
  allowLocalMcpTool?: (ctx: {
    nodeId: string;
    server: string;
    tool: string;
    pluginConfig?: Record<string, unknown>;
  }) => boolean;
  defaultPlatforms?: Array<"ios" | "android" | "macos" | "windows" | "linux" | "unknown">;
  dangerous?: boolean;
  standingApproval?: {
    kind: "placement";
    scope: string;
  };
  foregroundRestrictedOnIos?: boolean;
  classifyRisk?: (
    ctx: Pick<OPluginNodeInvokePolicyContext, "command" | "params">,
  ) => NonNullable<OPluginNodeInvokePolicyContext["risk"]>;
  handle: (
    ctx: OPluginNodeInvokePolicyContext,
  ) => Promise<OPluginNodeInvokePolicyResult> | OPluginNodeInvokePolicyResult;
};

export type OPluginSecurityAuditContext = {
  config: OConfig;
  sourceConfig: OConfig;
  env: NodeJS.ProcessEnv;
  stateDir: string;
  configPath: string;
};

export type OPluginSecurityAuditCollector = (
  ctx: OPluginSecurityAuditContext,
) => SecurityAuditFinding[] | Promise<SecurityAuditFinding[]>;

export type OGatewayDiscoveryAdvertiseContext = {
  machineDisplayName: string;
  gatewayPort: number;
  gatewayTlsEnabled: boolean;
  gatewayTlsFingerprintSha256?: string;
  gatewayDirectReachable: boolean;
  tailnetDns?: string;
  sshPort?: number;
  cliPath?: string;
  minimal: boolean;
};

export type OGatewayDiscoveryService = {
  id: string;
  advertise: (
    ctx: OGatewayDiscoveryAdvertiseContext,
  ) => void | Promise<void | { stop?: () => void | Promise<void> }>;
};

export type OPluginServiceHealth = {
  reportFailure: (error: unknown) => void;
  clearFailure: () => void;
};

export type OPluginServiceContext = {
  config: OConfig;
  workspaceDir?: string;
  stateDir: string;
  logger: PluginLogger;
  serviceHealth?: OPluginServiceHealth;
  catalogExports?: import("./service-catalog-exports.js").PluginServiceCatalogExports;
  scheduler?: PluginServiceSchedulerV1;
  controlUiIngress?: import("./gateway-ingress.types.js").GatewayControlUiIngressFactoryV2;
  getCron?: () =>
    | (import("./hook-gateway.types.js").PluginHookGatewayCronService & {
        readEventSources?: () => Promise<
          import("../cron/event-source.js").CronEventSourceSnapshot[]
        >;
        runEvent?: (
          id: string,
          input: Omit<import("../cron/event-source.js").CronEventRunOptions, "commitGuard"> & {
            assertCurrent: () => void;
          },
        ) => Promise<import("../cron/event-source.js").CronEventRunResult>;
        enqueueRun?: (
          id: string,
          mode?: import("../cron/service/state.js").CronRunMode,
        ) => Promise<import("../cron/service-contract.js").CronServiceRunResult>;
      })
    | undefined;
  mcpEvents?: {
    prepareSource: (input: {
      jobId: string;
      sourceIdentity: string;
      serverName: string;
    }) => Promise<{
      accountId: string;
      principalId: string;
      assertCurrent: () => void;
      revalidate: () => Promise<void>;
      request: (
        method: "server/discover" | "events/list" | "events/subscribe",
        params: Record<string, unknown>,
        signal: AbortSignal,
      ) => Promise<unknown>;
      unsubscribe: (signal: AbortSignal) => Promise<unknown>;
      dispose: () => void;
    }>;
  };
  invokeNode?: (
    params: Omit<
      Parameters<import("./runtime/types.js").PluginRuntime["nodes"]["invoke"]>[0],
      "scopes"
    >,
  ) => Promise<unknown>;
  openNodeDuplex?: (
    params: Omit<
      Parameters<import("./runtime/types.js").PluginRuntime["nodes"]["openDuplex"]>[0],
      "scopes"
    > & { assertCurrent?: () => void },
  ) => ReturnType<import("./runtime/types.js").PluginRuntime["nodes"]["openDuplex"]>;
  gatewayEvents?: import("./gateway-events.js").OPluginGatewayEvents;
  startupTrace?: {
    detail?: (name: string, metrics: ReadonlyArray<readonly [string, number | string]>) => void;
    measure: <T>(name: string, run: () => T | Promise<T>) => Promise<T>;
  };
  internalDiagnostics?: {
    collectAgentCleanupMetrics?: typeof import("../infra/agent-cleanup-metrics.js").collectAgentCleanupMetrics;
    collectAgentRunRegistryMetrics?: typeof import("../infra/agent-run-registry-state.js").collectAgentRunRegistryMetrics;
    readTurnObjectCensus?: typeof import("../infra/turn-object-census.js").readTurnObjectCensus;
    collectOutboundHttpBodyMetrics?: () => {
      read: typeof import("../infra/net/outbound-http-body-metrics.js").getOutboundHttpBodyMetrics;
      stop: () => void;
    };
    onGatewayWsMetrics?: (
      listener: import("../infra/gateway-ws-metrics.js").GatewayWsMetricsListener,
    ) => () => void;
    onWorkerRequestMetrics?: (
      listener: import("../infra/worker-request-diagnostics.js").WorkerRequestMetricsListener,
    ) => () => void;
    onPluginMetrics?: (listener: import("./plugin-metrics.js").PluginMetricsListener) => () => void;
    getRuntimeIdentity?: () => { processInstanceId: string; buildId?: string };
    onGatewayWorkMetrics?: (
      listener: (
        snapshot: import("../infra/gateway-work-metrics.js").GatewayWorkMetricsSnapshot | undefined,
      ) => void,
    ) => () => void;
    emit: (event: DiagnosticEventInput, privateData?: DiagnosticEventPrivateData) => void;
    onEvent: (
      listener: (
        event: DiagnosticEventPayload,
        metadata: DiagnosticEventMetadata,
        privateData: DiagnosticEventPrivateData,
      ) => void,
      filter?: InternalDiagnosticEventInterest<DiagnosticEventPayload["type"]>,
      options?: { includePrivateData?: boolean },
    ) => () => void;
    registerTracePropagationBridge?: (
      bridge: DiagnosticTracePropagationBridgeContract<
        DiagnosticEventPayload,
        DiagnosticEventMetadata
      >,
    ) => () => void;
  };
};

export type OPluginService = {
  apiVersion?: 1;
  id: string;
  validateCronEventOptions?: (options: Readonly<Record<string, unknown>>) => undefined;
  catalogExports?: { allowlistPath: readonly string[] };
  reload?: { configPrefixes: readonly string[] };
  start: (ctx: OPluginServiceContext) => void | Promise<void>;
  stop?: (ctx: OPluginServiceContext) => void | Promise<void>;
};

export type OPluginServiceContextV2 = OPluginServiceContext & {
  scheduler: PluginServiceSchedulerV1;
};

export type OPluginServiceV2 = Omit<
  OPluginService,
  "apiVersion" | "start" | "stop"
> & {
  apiVersion: 2;
  start: (ctx: OPluginServiceContextV2) => void | Promise<void>;
  stop?: (ctx: OPluginServiceContextV2) => void | Promise<void>;
};

export type OPluginChannelRegistration<
  Plugin extends import("../channels/plugins/types.plugin.js").AnyChannelPlugin =
    import("../channels/plugins/types.plugin.js").ChannelPlugin,
> = {
  plugin: Plugin;
};

export type PluginRegistrationMode =
  | "full"
  | "discovery"
  | "tool-discovery"
  | "setup-only"
  | "setup-runtime"
  | "cli-metadata"
  | "memory-backend";

export type {
  PluginServiceSessionWorkV1,
  PluginServiceSessionWorkContextV1,
} from "./service-session-work.types.js";

export type OPluginServiceContextV3 = OPluginServiceContextV2 & {
  sessionWork: import("./service-session-work.types.js").PluginServiceSessionWorkV1;
};

export type OPluginServiceV3 = Omit<
  OPluginService,
  "apiVersion" | "start" | "stop"
> & {
  apiVersion: 3;
  start: (ctx: OPluginServiceContextV3) => void | Promise<void>;
  stop?: (ctx: OPluginServiceContextV3) => void | Promise<void>;
};
