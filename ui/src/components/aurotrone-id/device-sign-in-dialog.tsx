import "./owner-devices-dialog.css";
import { createSignal, onSettled, Show } from "solid-js";
import type { GatewayBrowserClient } from "../../api/gateway.ts";
import { registerOIdDialogsEnglish } from "../../i18n/locales/en-o-id-dialogs.ts";
import { registerOIdEnglish } from "../../i18n/locales/en-o-id.ts";
import {
  beginOIdDeviceSignIn,
  finishOIdDeviceSignIn,
  type OIdDeviceSignIn,
  type OIdLinkOutcome,
} from "../../lib/o-id/device-sign-in.ts";
import { AurotroneIdFeatureSignal } from "../../lib/o-id/feature-lifetime.ts";
import type { OIdSignedIn } from "../../lib/o-id/types.ts";
import { AurotroneIdUiError, type OIdUiError } from "../../lib/o-id/ui-error.ts";
import { registerEnglishCatalog, t } from "../../lib/reactive/i18n.ts";
import { showToast } from "../../lib/toast.ts";
import { withPromiseModalHost } from "../promise-modal-host.ts";
import { IconButton } from "../solid/icon-button.tsx";
import { OIdErrorMessage } from "./error-message.tsx";

registerEnglishCatalog(registerOIdDialogsEnglish);
registerEnglishCatalog(registerOIdEnglish);

export function showDeviceSignInDialog(params: {
  client: GatewayBrowserClient;
  basePath: string;
  link?: boolean;
}): Promise<{ signedIn: OIdSignedIn; link?: OIdLinkOutcome } | null> {
  const lifetime = { signal: AurotroneIdFeatureSignal(), value: null };
  return withPromiseModalHost<{
    signedIn: OIdSignedIn;
    link?: OIdLinkOutcome;
  } | null>(lifetime, (modal) => {
    modal.render(() => {
      const [started, setStarted] = createSignal<OIdDeviceSignIn | null>(null);
      const [error, setError] = createSignal<OIdUiError | null>(null);
      onSettled(() => {
        const stop = new AbortController();
        void (async () => {
          try {
            const code = await beginOIdDeviceSignIn(params.client);
            stop.signal.throwIfAborted();
            setStarted(code);
            const done = await finishOIdDeviceSignIn({
              client: params.client,
              started: code,
              basePath: params.basePath,
              signal: stop.signal,
              link: params.link,
            });
            if (!params.link) {
              showToast({
                severity: "success",
                message: t("oId.signedIn", {
                  account: done.signedIn.email ?? t("oId.accountFallback"),
                }),
              });
            }
            modal.finish(done);
          } catch (cause) {
            if (!stop.signal.aborted && !modal.settled) {
              setError(AurotroneIdUiError(cause, "signIn"));
            }
          }
        })();
        return () => stop.abort();
      });
      return (
        <o-modal-dialog
          class="o-id-owner-dialog o-id-owner-dialog--approval"
          label={t("oId.deviceSignInTitle")}
          onModal-cancel={() => modal.finish(null)}
        >
          <div class="exec-approval-card o-id-devices">
            <h2 class="o-id-devices__title">{t("oId.deviceSignInTitle")}</h2>
            <IconButton
              class="o-id-devices__close"
              icon="x"
              label={t("common.close")}
              tooltip={false}
              onClick={() => modal.finish(null)}
            />
            <Show
              when={error()}
              fallback={
                <>
                  <p class="o-id-devices__description">{t("oId.deviceSignInBody")}</p>
                  <div class="o-id-approval__number" aria-live="polite">
                    <Show
                      when={started()}
                      fallback={
                        <span class="o-id-approval__waiting">
                          <span class="btn__spinner" aria-hidden="true" />
                        </span>
                      }
                    >
                      {(code) => <span class="mono">{code().userCode}</span>}
                    </Show>
                  </div>
                  <Show when={started()}>
                    {(code) => (
                      <>
                        <span class="o-id-approval__waiting">
                          <span class="btn__spinner" aria-hidden="true" />
                          {t("oId.deviceSignInWaiting")}
                        </span>
                        <o-modal-actions class="exec-approval-actions">
                          <button type="button" class="btn" onClick={() => modal.finish(null)}>
                            {t("common.cancel")}
                          </button>
                          <a
                            class="btn primary"
                            data-link-reader-external
                            href={code().verificationUriComplete ?? code().verificationUri}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {t("oId.deviceSignInOpen")}
                          </a>
                        </o-modal-actions>
                      </>
                    )}
                  </Show>
                </>
              }
            >
              {(message) => (
                <div class="o-id-devices__error" role="alert">
                  <OIdErrorMessage error={message()} />
                </div>
              )}
            </Show>
          </div>
        </o-modal-dialog>
      );
    });
  });
}
