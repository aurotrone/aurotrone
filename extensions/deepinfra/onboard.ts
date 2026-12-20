import {
  createAliasOnlyPresetAppliers,
  type OConfig,
} from "o/plugin-sdk/provider-onboard";
import { DEEPINFRA_DEFAULT_MODEL_REF } from "./provider-static-catalog.js";

export function applyDeepInfraConfig(
  cfg: OConfig,
  modelRef: string = DEEPINFRA_DEFAULT_MODEL_REF,
): OConfig {
  return createAliasOnlyPresetAppliers({ modelRef, alias: "DeepInfra" }).applyConfig(cfg);
}
