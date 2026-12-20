const AUROTRONE_NATIVE_PLUGIN_PACKAGES = new Set([
  "@aurotrone/acpx",
  "@aurotrone/cloudflare",
  "@aurotrone/diffs",
  "@aurotrone/feishu",
]);

/**
 * @param {string} packageName
 * @returns {"" | "code-plugin"}
 */
export function resolveOAuroHubPackageFamily(packageName) {
  return AUROTRONE_NATIVE_PLUGIN_PACKAGES.has(packageName) ? "code-plugin" : "";
}
