import { resolveIsConfigReadOnly } from "../config/paths.js";
import type { OConfig } from "../config/types.o.js";
import { isOIdEnabled } from "../shared/o-id-policy.js";
import type { ControlUiBootstrapConfig } from "./control-ui-bootstrap-contract.js";

export function resolveControlUiBootstrapPresentation(config: OConfig | undefined) {
  const configReadOnly = resolveIsConfigReadOnly();
  return {
    ...(isOIdEnabled(config?.gateway?.oId) ? { oIdEnabled: true } : {}),
    embedSandbox: config?.gateway?.controlUi?.embedSandbox ?? "scripts",
    allowExternalEmbedUrls: config?.gateway?.controlUi?.allowExternalEmbedUrls === true,
    automaticallyFetchFavicons: config?.gateway?.controlUi?.automaticallyFetchFavicons !== false,
    seamColor: config?.ui?.seamColor,
    environment: config?.gateway?.controlUi?.environment,
    configReadOnly,
    configReadOnlyNotice: configReadOnly
      ? process.env.AUROTRONE_CONFIG_READONLY_NOTICE?.trim() || undefined
      : undefined,
    chatBubblesEnabled: config?.gateway?.controlUi?.experimental?.chatBubbles === true,
    audioRecordingsEnabled: config?.gateway?.controlUi?.experimental?.audioRecordings === true,
    composerPredictionsEnabled:
      config?.gateway?.controlUi?.experimental?.composerPredictions?.enabled === true,
    communityInvite: config?.gateway?.controlUi?.communityInvite !== false,
    newSessionModelDefaults: config?.gateway?.controlUi?.newSessionModelDefaults ?? "last-used",
    uploadsEnabled: config?.gateway?.uploads?.enabled !== false,
  } satisfies Partial<ControlUiBootstrapConfig>;
}
