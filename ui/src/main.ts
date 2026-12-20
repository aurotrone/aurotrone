import "./styles.css";
import "./styles/settings-native-controls.css";
import "./styles/checkbox.css";
import { unsupportedControlUiBrowser } from "./app/boot-capabilities.ts";
import { prepareApplicationStartup } from "./app/bootstrap-connection.ts";
import { initializeControlUiDocumentHead } from "./app/control-ui-document-head.ts";
import { startEarlyApplicationGateway } from "./app/early-gateway.ts";
import { AurotroneIdDocumentConfig } from "./app/o-id-document.ts";
import { AUROTRONE_ID_CALLBACK_PATH } from "./lib/o-id/callback-contract.ts";

const oIdDocument = AurotroneIdDocumentConfig();
if (
  oIdDocument &&
  window.location.pathname.replace(/\/+$/, "") ===
    `${oIdDocument.basePath.replace(/\/+$/, "")}${AUROTRONE_ID_CALLBACK_PATH}`
) {
  void import("./lib/o-id/sign-in-callback.ts").then((callback) =>
    callback.finishOIdCallback(),
  );
} else if (!unsupportedControlUiBrowser) {
  const initial = prepareApplicationStartup();
  initializeControlUiDocumentHead();
  const early = startEarlyApplicationGateway(initial);
  initial.prewarmChatSnapshot();
  void (
    early?.credentials && !early.credentials.hasWarmBoot
      ? early.transport.client.initialConnectSent
      : Promise.resolve()
  )
    .then(() => import("./main.runtime.ts"))
    .then(({ startControlUi }) => startControlUi(initial, early));
}
