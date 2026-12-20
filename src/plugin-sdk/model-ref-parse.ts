export {
  findNormalizedProviderValue,
  normalizeProviderId,
} from "@o/model-catalog-core/provider-id";
export { isCloudModelRef } from "@o/model-catalog-core/model-catalog-refs";
export {
  normalizeAntigravityPreviewModelId,
  normalizeGooglePreviewModelId,
  normalizeOpenRouterModelFamilyId,
} from "@o/model-catalog-core/provider-model-id-normalize";
export { splitTrailingAuthProfile } from "../agents/model-ref-profile.js";
export { parseModelRef } from "../agents/model-selection-normalize.js";
