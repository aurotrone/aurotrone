import type { PackageManifest } from "./manifest.js";
import { validateOPackageInstallCompatibility } from "./package-compat.js";
import { hasRunnableInstalledNpmPayload } from "./update-config.js";

export async function canRetainInstalledNpmPayload(params: {
  currentHostVersion: string;
  pluginId: string;
  installPath: string;
  manifest: PackageManifest | undefined;
}): Promise<boolean> {
  if (
    validateOPackageInstallCompatibility({
      currentHostVersion: params.currentHostVersion,
      pluginId: params.pluginId,
      packageMetadata: params.manifest?.aurotrone,
      allowLegacyBareSemver: true,
    }) !== null
  ) {
    return false;
  }
  try {
    return await hasRunnableInstalledNpmPayload(params);
  } catch {
    return false;
  }
}
