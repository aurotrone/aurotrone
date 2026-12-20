import type { LegacyConfigRule } from "../../config/legacy.shared.js";
import type { OConfig } from "../../config/types.js";
import { loadBundledPluginPublicArtifactModuleFromCandidatesSync } from "../../plugins/public-surface-loader.js";

type BundledChannelDoctorCompatibilityMutation = {
  config: OConfig;
  changes: string[];
};

type BundledChannelDoctorContractApi = {
  legacyConfigRules?: readonly LegacyConfigRule[];
  normalizeCompatibilityConfig?: (params: {
    cfg: OConfig;
  }) => BundledChannelDoctorCompatibilityMutation;
};

export function loadBundledChannelDoctorContractApi(
  channelId: string,
): BundledChannelDoctorContractApi | undefined {
  return (
    loadBundledPluginPublicArtifactModuleFromCandidatesSync<BundledChannelDoctorContractApi>({
      dirName: channelId.trim(),
      artifactCandidates: ["doctor-contract-api.js"],
    }) ?? undefined
  );
}
