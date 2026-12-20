import type { OConfig } from "../config/types.o.js";
import type {
  RealtimeVoiceAgentConsultRunner,
  RealtimeVoiceAudioFormat,
  RealtimeVoiceBridgeCallbacks,
  RealtimeVoiceGatewayControl,
  RealtimeVoiceProviderCapabilities,
  RealtimeVoiceProviderConfig,
  RealtimeVoiceTool,
} from "./provider-types.js";

export type RealtimeVoiceProviderResolveConfigContext = {
  cfg: OConfig;
  rawConfig: RealtimeVoiceProviderConfig;
  agentId?: string;
  surface?: "browser-session" | "gateway-relay" | "bridge";
  autoRespondToAudio?: boolean;
  requiredCapabilities?: Pick<RealtimeVoiceProviderCapabilities, "supportsVideoFrames">;
};

export type RealtimeVoiceProviderConfiguredContext = {
  cfg?: OConfig;
  agentId?: string;
  providerConfig: RealtimeVoiceProviderConfig;
};

export type RealtimeVoiceBridgeCreateRequest = RealtimeVoiceBridgeCallbacks & {
  cfg?: OConfig;
  agentId?: string;
  providerConfig: RealtimeVoiceProviderConfig;
  audioFormat?: RealtimeVoiceAudioFormat;
  instructions?: string;
  language?: string;
  autoRespondToAudio?: boolean;
  interruptResponseOnInputAudio?: boolean;
  tools?: RealtimeVoiceTool[];
  runAgentConsult?: RealtimeVoiceAgentConsultRunner;
};

export type RealtimeVoiceBrowserSessionCreateRequest = {
  cfg?: OConfig;
  providerConfig: RealtimeVoiceProviderConfig;
  instructions?: string;
  tools?: RealtimeVoiceTool[];
  model?: string;
  voice?: string;
  vadThreshold?: number;
  silenceDurationMs?: number;
  prefixPaddingMs?: number;
  reasoningEffort?: string;
  runAgentConsult?: RealtimeVoiceAgentConsultRunner;
} & (
  | { clientControl?: undefined; gatewayControl?: RealtimeVoiceGatewayControl }
  | {
      clientControl: { owner: "gateway" };
      gatewayControl: RealtimeVoiceGatewayControl &
        Required<Pick<RealtimeVoiceGatewayControl, "bindControl">>;
    }
);
