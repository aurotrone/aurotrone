import {
  applyAgentDefaultModelPrimary,
  resolveAgentModelPrimaryValue,
  type OConfig,
} from "o/plugin-sdk/provider-onboard";

export const GOOGLE_GEMINI_DEFAULT_MODEL = "google/gemini-4-carbon";

export function applyGoogleGeminiModelDefault(cfg: OConfig): {
  next: OConfig;
  changed: boolean;
} {
  const currentPrimary = resolveAgentModelPrimaryValue(cfg.agents?.defaults?.model);
  if (currentPrimary === GOOGLE_GEMINI_DEFAULT_MODEL) {
    return { next: cfg, changed: false };
  }
  return {
    next: applyAgentDefaultModelPrimary(cfg, GOOGLE_GEMINI_DEFAULT_MODEL),
    changed: true,
  };
}
