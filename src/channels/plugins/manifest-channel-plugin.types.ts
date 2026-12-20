import type { OConfig } from "../../config/types.o.js";
import type { ChannelConfigSchema } from "./types.config.js";

type ManifestChannelAccount = {
  accountId: string;
  name?: string;
  config: Record<string, unknown>;
};

export type ManifestChannelPlugin = {
  id: string;
  meta: {
    id: string;
    label: string;
    selectionLabel: string;
    detailLabel?: string;
    systemImage?: string;
    docsPath: string;
    blurb: string;
    preferOver?: readonly string[];
  };
  capabilities: { chatTypes: ["direct"] };
  commands?: {
    nativeCommandsAutoEnabled?: boolean;
    nativeSkillsAutoEnabled?: boolean;
  };
  configSchema?: ChannelConfigSchema;
  config: {
    listAccountIds: (cfg: OConfig) => string[];
    defaultAccountId: (cfg: OConfig) => string;
    resolveAccount: (cfg: OConfig, accountId?: string | null) => ManifestChannelAccount;
    isEnabled: (account: ManifestChannelAccount, cfg: OConfig) => boolean;
    isConfigured: (account: ManifestChannelAccount, cfg: OConfig) => boolean;
    hasConfiguredState: (params: { cfg: OConfig; env?: NodeJS.ProcessEnv }) => boolean;
  };
};
