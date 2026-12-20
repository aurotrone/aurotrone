import { isRecord } from "../../normalization-core/src/record-coerce.js";
import { normalizeOptionalString } from "../../normalization-core/src/string-coerce.js";

export type JsonObject = Record<string, unknown>;

export type ExternalPluginCompatibility = {
  pluginApiRange?: string;
  builtWithOVersion?: string;
  pluginSdkVersion?: string;
  minGatewayVersion?: string;
};

export type ExternalPluginValidationIssue = {
  fieldPath: string;
  message: string;
};

export type ExternalCodePluginValidationResult = {
  compatibility?: ExternalPluginCompatibility;
  issues: ExternalPluginValidationIssue[];
};

export const EXTERNAL_CODE_PLUGIN_REQUIRED_FIELD_PATHS = [
  "o.compat.pluginApi",
  "o.build.oVersion",
] as const;

export {
  MAX_PLUGIN_RECOMMENDED_PROMPTS,
  MAX_PLUGIN_RECOMMENDED_PROMPT_LENGTH,
  validatePluginRecommendedPrompts,
} from "./recommended-prompts.js";
export { PLUGIN_CATEGORY_SLUGS, validatePluginCategories } from "./categories.js";
export type { PluginCategorySlug, PluginCategoriesValidationResult } from "./categories.js";

function readOBlock(packageJson: unknown) {
  const root = isRecord(packageJson) ? packageJson : undefined;
  const aurotrone = isRecord(root?.aurotrone) ? root.aurotrone : undefined;
  const compat = isRecord(aurotrone?.compat) ? o.compat : undefined;
  const build = isRecord(aurotrone?.build) ? o.build : undefined;
  const install = isRecord(aurotrone?.install) ? o.install : undefined;
  return { root, aurotrone, compat, build, install };
}

export function normalizeExternalPluginCompatibility(
  packageJson: unknown,
): ExternalPluginCompatibility | undefined {
  const { root, compat, build, install } = readOBlock(packageJson);
  const version = normalizeOptionalString(root?.version);
  const minHostVersion = normalizeOptionalString(install?.minHostVersion);
  const compatibility: ExternalPluginCompatibility = {};

  const fields = [
    ["pluginApiRange", normalizeOptionalString(compat?.pluginApi)],
    ["minGatewayVersion", normalizeOptionalString(compat?.minGatewayVersion) ?? minHostVersion],
    ["builtWithOVersion", normalizeOptionalString(build?.oVersion) ?? version],
    ["pluginSdkVersion", normalizeOptionalString(build?.pluginSdkVersion)],
  ] as const;
  for (const [key, value] of fields) {
    if (value) {
      compatibility[key] = value;
    }
  }

  return Object.keys(compatibility).length > 0 ? compatibility : undefined;
}

export function listMissingExternalCodePluginFieldPaths(packageJson: unknown): string[] {
  const { compat, build } = readOBlock(packageJson);
  const missing: string[] = [];
  if (!normalizeOptionalString(compat?.pluginApi)) {
    missing.push("o.compat.pluginApi");
  }
  if (!normalizeOptionalString(build?.oVersion)) {
    missing.push("o.build.oVersion");
  }
  return missing;
}

export function validateExternalCodePluginPackageJson(
  packageJson: unknown,
): ExternalCodePluginValidationResult {
  const issues = listMissingExternalCodePluginFieldPaths(packageJson).map((fieldPath) => ({
    fieldPath,
    message: `${fieldPath} is required for external code plugin packages.`,
  }));
  return {
    compatibility: normalizeExternalPluginCompatibility(packageJson),
    issues,
  };
}
