import type { OConfig } from "../../config/types.o.js";

export async function commitNonInteractiveOnboardConfig(params: {
  nextConfig: OConfig;
  baseConfig: OConfig;
  baseHash?: string;
  reset?: boolean;
}): Promise<OConfig> {
  const { writeWizardConfigFile } = await import("../../wizard/setup.shared.js");
  return (
    await writeWizardConfigFile(params.nextConfig, {
      mergeBase: params.baseConfig,
      allowConfigSizeDrop: params.reset === true,
      ...(params.baseHash !== undefined ? { baseHash: params.baseHash } : {}),
    })
  ).nextConfig;
}
