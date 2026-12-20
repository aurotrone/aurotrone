const AUROTRONE_NATIVE_PLUGIN_PACKAGES = new Set([
  "@o/acpx",
  "@o/cloudflare",
  "@o/diffs",
  "@o/feishu",
]);

/**
 * @param {string} packageName
 * @returns {"" | "code-plugin"}
 */
export function resolveOClawHubPackageFamily(packageName) {
  return AUROTRONE_NATIVE_PLUGIN_PACKAGES.has(packageName) ? "code-plugin" : "";
}
