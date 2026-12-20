import type { OConfig } from "../config/types.o.js";

export type OPluginNodeHostCommandAvailabilityContext = {
  config: OConfig;
  env: NodeJS.ProcessEnv;
};

export type OPluginNodeHostCommandIo = {
  emitChunk(chunk: string): Promise<void>;
  onInput(callback: (payloadJSON: string) => void): void;
  frames?: {
    send(message: Uint8Array): Promise<void>;
    onMessage(listener: (message: Uint8Array) => void | Promise<void>): () => void;
  };
  signal: AbortSignal;
};

export type OPluginNodeWorkspace = {
  workspaceDir: string;
  environmentId: string;
  sessionId: string;
  ownerEpoch: number;
  sessionKey: string;
};

export type OPluginNodeWorkspaceLease = {
  workspaceDir: string;
  homeDir?: string;
  release: () => void;
  processEnvironment?: {
    prepare: (sanitizedEnv: NodeJS.ProcessEnv) => NodeJS.ProcessEnv;
    assertCurrent: () => void;
    redactOutput: (text: string) => string;
  };
};

export type OPluginNodeHostCommandContext = {
  sendNodeEvent(event: string, payload: unknown): Promise<unknown>;
  sessionKey?: string;
  signal?: AbortSignal;
  prepareExecAuthorization?: (source: "human-approved" | "session-full") => () => void;
  /** @deprecated Use acquireManagedWorkspaceAsync; final compatibility day: 2026-12-31. Removal in the first January 2027 stable release. */
  acquireManagedWorkspace?: (request: OPluginNodeWorkspace) => {
    workspaceDir: string;
    homeDir?: string;
    release: () => void;
  };
  acquireManagedWorkspaceAsync?: (
    request: OPluginNodeWorkspace,
  ) => Promise<OPluginNodeWorkspaceLease>;
};

type OPluginNodeHostCommandBase = {
  command: string;
  cap?: string;
  dangerous?: boolean;
  prepare?: (context: OPluginNodeHostCommandAvailabilityContext) => Promise<void> | void;
  isAvailable?: (context: OPluginNodeHostCommandAvailabilityContext) => boolean;
  watchAvailability?: (
    context: OPluginNodeHostCommandAvailabilityContext,
    onChange: () => void,
  ) => (() => void | Promise<void>) | void;
  onDisconnect?: () => Promise<void> | void;
  hasActiveWork?: () => boolean;
  computerUse?: (context: OPluginNodeHostCommandAvailabilityContext) => unknown;
  agentTool?: {
    name: string;
    description: string;
    parameters?: Record<string, unknown>;
    defaultPlatforms?: Array<"ios" | "android" | "macos" | "windows" | "linux" | "unknown">;
    mcp?: { server: string; tool: string };
  };
};

export type OPluginNodeHostCommand = OPluginNodeHostCommandBase & {
  duplex?: boolean | "optional";
  handle: (
    paramsJSON?: string | null,
    io?: OPluginNodeHostCommandIo,
    context?: OPluginNodeHostCommandContext,
  ) => Promise<string>;
};
