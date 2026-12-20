import type { OConfig } from "../config/types.o.js";
import type {
  RealtimeTranscriptionProviderConfig,
  RealtimeTranscriptionSessionCallbacks,
} from "./provider-types.js";

export type RealtimeTranscriptionProviderResolveConfigContext = {
  cfg: OConfig;
  rawConfig: RealtimeTranscriptionProviderConfig;
  /** Explicit session selection. Takes precedence over saved provider aliases and defaults. */
  requestedModel?: string;
};

export type RealtimeTranscriptionProviderConfiguredContext = {
  cfg?: OConfig;
  providerConfig: RealtimeTranscriptionProviderConfig;
  selectedExplicitly?: boolean;
};

export type RealtimeTranscriptionSessionCreateRequest = RealtimeTranscriptionSessionCallbacks & {
  cfg?: OConfig;
  providerConfig: RealtimeTranscriptionProviderConfig;
};
