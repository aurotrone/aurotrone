import { resolveAgentDir } from "o/plugin-sdk/agent-scope-runtime";
import { formatErrorMessage } from "o/plugin-sdk/error-runtime";
import type { PluginCapabilityCatalogHostContext } from "o/plugin-sdk/plugin-entry";
import {
  isProviderAuthProfileConfigured,
  isProviderAuthProfileConfiguredAsync,
  resolveProviderAuthProfileApiKey,
} from "o/plugin-sdk/provider-auth";
import {
  createProviderHttpError,
  readProviderJsonResponse,
  readProviderTextResponse,
  resolveProviderRequestHeaders,
} from "o/plugin-sdk/provider-http";
import {
  captureWsEventAsync,
  createDebugProxyWebSocketAgent,
  resolveDebugProxySettings,
} from "o/plugin-sdk/proxy-capture";
import { createRealtimeTranscriptionWebSocketSession } from "o/plugin-sdk/realtime-transcription-session";
import { warn } from "o/plugin-sdk/runtime-env";
import { redactSensitiveText } from "o/plugin-sdk/security-runtime";
import { fetchWithSsrFGuard } from "o/plugin-sdk/ssrf-runtime";

export const openAIRealtimeHost = {
  resolveAgentDir,
  isProviderAuthProfileConfigured,
  isProviderAuthProfileConfiguredAsync,
  resolveProviderAuthProfileApiKey,
  resolveProviderRequestHeaders,
  createRealtimeTranscriptionWebSocketSession,
  captureWsEventAsync,
  createDebugProxyWebSocketAgent,
  resolveDebugProxySettings,
  fetchWithSsrFGuard,
  createProviderHttpError,
  readProviderJsonResponse,
  readProviderTextResponse,
  formatErrorMessage,
  warn,
  redactSensitiveText,
} satisfies Omit<
  PluginCapabilityCatalogHostContext,
  | "isProviderApiKeyConfigured"
  | "isProviderApiKeyConfiguredAsync"
  | "resolveApiKeyForProvider"
  | "captureWsEvent"
>;

export type OpenAIRealtimeHost = typeof openAIRealtimeHost;
