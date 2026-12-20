import type { AuthProfileStore, OAuthCredential } from "../agents/auth-profiles/types.js";
import type { ModelProviderAuthMode, ModelProviderConfig } from "../config/types.js";
import type { OConfig } from "../config/types.o.js";

export type ProviderResolveSyntheticAuthContext = {
  config?: OConfig;
  provider: string;
  providerConfig?: ModelProviderConfig;
};

export type ProviderNativeAuthDisplay = {
  kind: "subscription" | "api" | "native";
  plan?: string;
};

export type ProviderSyntheticAuthResult = {
  apiKey: string;
  source: string;
  mode: Exclude<ModelProviderAuthMode, "aws-sdk" | "none" | "native-command">;
  expiresAt?: number;
  nativeAuth?: {
    runtime: string;
    mode: "api-key" | "oauth" | "token";
    display?: ProviderNativeAuthDisplay;
  };
};

export type ProviderResolveExternalAuthProfilesContext = {
  config?: OConfig;
  agentDir?: string;
  workspaceDir?: string;
  env: NodeJS.ProcessEnv;
  store: AuthProfileStore;
};

export type ProviderExternalAuthProfile = {
  profileId: string;
  credential: OAuthCredential;
  persistence?: "runtime-only" | "persisted";
};

export type ProviderExternalAuthProfileResolver = (params: {
  config?: OConfig;
  workspaceDir?: string;
  env?: NodeJS.ProcessEnv;
  context: ProviderResolveExternalAuthProfilesContext;
}) => ProviderExternalAuthProfile[];
