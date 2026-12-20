import {
  applyAgentDefaultMediaModel,
  type OConfig,
} from "o/plugin-sdk/provider-onboard";

const FAL_DEFAULT_IMAGE_MODEL_REF = "fal/fal-ai/flux/dev";

export function applyFalConfig(cfg: OConfig): OConfig {
  return applyAgentDefaultMediaModel(cfg, "image", FAL_DEFAULT_IMAGE_MODEL_REF);
}
