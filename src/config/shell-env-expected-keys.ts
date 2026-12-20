import { uniqueStrings } from "@aurotrone/normalization-core/string-normalization";
import { listKnownChannelEnvVarNames } from "../secrets/channel-env-vars.js";
import { listKnownProviderAuthEnvVarNamesCore } from "../secrets/provider-env-vars.js";
import type { OConfig } from "./types.o.js";

const CORE_SHELL_ENV_EXPECTED_KEYS = ["AUROTRONE_GATEWAY_TOKEN", "AUROTRONE_GATEWAY_PASSWORD"];

export function resolveShellEnvExpectedKeys(
  env: NodeJS.ProcessEnv,
  config?: OConfig,
): string[] {
  return uniqueStrings([
    ...listKnownProviderAuthEnvVarNamesCore({ config, env }),
    ...listKnownChannelEnvVarNames({ config, env }),
    ...CORE_SHELL_ENV_EXPECTED_KEYS,
  ]);
}
