import type { OpenAICompatibleModelDiscoveryOptions } from "o/plugin-sdk/provider-catalog-live-runtime";
import { projectRequestyModels, REQUESTY_MODELS_PATH } from "./provider-models.js";

export const REQUESTY_LIVE_MODEL_DISCOVERY: OpenAICompatibleModelDiscoveryOptions = {
  endpointPath: REQUESTY_MODELS_PATH,
  projectRows: projectRequestyModels,
};
