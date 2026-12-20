import "../../styles/exec-approval-card.css";
import { createSignal, Match, onSettled, Show, Switch } from "solid-js";
import type { GatewayBrowserClient } from "../../api/gateway.ts";
import { registerOIdDialogsEnglish } from "../../i18n/locales/en-o-id-dialogs.ts";
import { registerOIdEnglish } from "../../i18n/locales/en-o-id.ts";
import {
  guardOIdAccount,
  subscribeOIdAccount,
} from "../../lib/o-id/account.ts";
import { AurotroneIdFeatureSignal } from "../../lib/o-id/feature-lifetime.ts";
import {
  cancelRebind,
  commitRebind,
  prepareRebind,
  type RebindCommitResult,
  type RebindPlan,
  type RebindRefusal,
} from "../../lib/o-id/rebind.ts";
import type { OIdSignedIn } from "../../lib/o-id/types.ts";
import { AurotroneIdUiError, type OIdUiError } from "../../lib/o-id/ui-error.ts";
import { registerEnglishCatalog, t } from "../../lib/reactive/i18n.ts";
import { listen } from "../../lib/reactive/listener.ts";
import { showToast } from "../../lib/toast.ts";
import { withPromiseModalHost } from "../promise-modal-host.ts";
import { OIdErrorMessage } from "./error-message.tsx";

registerEnglishCatalog(registerOIdDialogsEnglish);
registerEnglishCatalog(registerOIdEnglish);

function rebindRefusalMessage(refusal: RebindRefusal, hostname: string): string {
  switch (refusal.code) {
    case "bad_kit":
      return t("oId.moveKeysBadKit");
    case "wrong_kit":
      return t("oId.moveKeysWrongKit", { fp: refusal.kitRoot, host: hostname });
    case "published_unverifiable":
      return t("oId.moveKeysUnverifiable");
    case "published_unavailable":
    case "binding_seq_too_low":
      return t("oId.moveKeysUnavailable");
    default:
      return refusal satisfies never;
  }
}

function KeyRow(props: { label: string; from: string; to: string }) {
  return (
    <div class="o-id-move-keys__row exec-approval-meta-row">
      <span>{props.label}</span>
      <span>
        <span class="o-id-move-keys__fp mono">{props.from}</span> →{" "}
        <span class="o-id-move-keys__fp mono">{props.to}</span>
      </span>
    </div>
  );
}

export function showMoveKeysDialog(params: {
  client: GatewayBrowserClient;
  signedIn: OIdSignedIn;
  hostname: string;
}): Promise<boolean> {
  const assertAccount = guardOIdAccount(params.signedIn);
  const feature = AurotroneIdFeatureSignal();
  if (feature.aborted) {
    return Promise.resolve(false);
  }
  return withPromiseModalHost<boolean>(undefined, (modal) => {
    modal.render(() => {
      const [kit, setKit] = createSignal("");
      const [plan, setPlan] = createSignal<RebindPlan | null>(null);
      const [busy, setBusy] = createSignal(false);
      const [refused, setRefused] = createSignal<string | null>(null);
      const [error, setError] = createSignal<OIdUiError | null>(null);
      const fail = (cause: unknown) => setError(AurotroneIdUiError(cause, "setup"));
      let inFlight = false;
      let committing = false;
      let retired = false;
      let input: HTMLInputElement | undefined;
      const retire = () => {
        retired = true;
        setPlan(null);
        setKit("");
        if (input) {
          input.value = "";
          input.defaultValue = "";
        }
        if (!committing) {
          modal.finish(false);
        }
      };
      onSettled(() => {
        const unsubscribe = subscribeOIdAccount(() => {
          try {
            assertAccount();
          } catch {
            retire();
          }
        });
        const stopFeature = listen(feature, "abort", retire, { once: true });
        if (feature.aborted) {
          retire();
        }
        return () => {
          unsubscribe();
          stopFeature();
          if (input) {
            input.value = "";
            input.defaultValue = "";
          }
          setKit("");
          setPlan(null);
        };
      });
      const run = async (operation: () => Promise<void>) => {
        inFlight = true;
        setBusy(true);
        try {
          await operation();
        } finally {
          inFlight = false;
          setBusy(false);
        }
      };

      const check = (kitText: string) =>
        run(async () => {
          setRefused(null);
          setError(null);
          try {
            const result = await prepareRebind({
              client: params.client,
              signedIn: params.signedIn,
              kitText,
            });
            if (retired || modal.settled) {
              return;
            }
            if (result.ok) {
              setKit("");
              setPlan(result.plan);
            } else {
              setRefused(rebindRefusalMessage(result, params.hostname));
            }
          } catch (cause) {
            if (retired || modal.settled) {
              return;
            }
            fail(cause);
          }
        });

      const move = (current: RebindPlan) =>
        run(async () => {
          setError(null);
          let result: RebindCommitResult;
          try {
            if (retired || feature.aborted) {
              retire();
              return;
            }
            committing = true;
            result = await commitRebind(params.client, current);
          } catch (cause) {
            if (retired) {
              showToast({ severity: "error", message: AurotroneIdUiError(cause, "setup").message });
              modal.finish(false);
            } else {
              fail(cause);
            }
            return;
          } finally {
            committing = false;
          }
          setPlan(null);
          showToast(
            result.followUpError === undefined
              ? { severity: "success", message: t("oId.moveKeysDone") }
              : {
                  severity: "warning",
                  message: t("oId.moveKeysDone"),
                  description: t("oId.moveKeysFollowUpFailed", { command: result.nextStep }),
                },
          );
          modal.finish(true);
        });

      const close = (event?: Event) => {
        if (inFlight) {
          event?.preventDefault();
          return;
        }
        if (plan()) {
          void cancelRebind(params.client).catch(() => undefined);
        }
        setPlan(null);
        setKit("");
        modal.finish(false);
      };

      return (
        <o-modal-dialog label={t("oId.moveToNewKeys")} onModal-cancel={close}>
          <div class="exec-approval-card o-id-move-keys">
            <h2>{t("oId.moveToNewKeys")}</h2>
            <p>{t("oId.moveKeysBody", { host: params.hostname })}</p>
            <Switch>
              <Match when={plan()}>
                {(current) => (
                  <>
                    <h3>{t("oId.moveKeysConfirm")}</h3>
                    <div class="o-id-move-keys__keys exec-approval-meta">
                      <div class="o-id-move-keys__row exec-approval-meta-row">
                        <span>{t("oId.moveKeysRoot")}</span>
                        <span>
                          <span class="o-id-move-keys__fp mono">{current().root}</span>{" "}
                          <span class="muted">{t("oId.moveKeysRootMatches")}</span>
                        </span>
                      </div>
                      <KeyRow
                        label={t("oId.moveKeysBinding")}
                        from={String(current().bindingSeq.from)}
                        to={String(current().bindingSeq.to)}
                      />
                      <KeyRow
                        label={t("oId.moveKeysEndpoint")}
                        from={current().endpoint.from}
                        to={current().endpoint.to}
                      />
                      <KeyRow
                        label={t("oId.moveKeysGateway")}
                        from={current().gateway.from}
                        to={current().gateway.to}
                      />
                    </div>
                  </>
                )}
              </Match>
              <Match when={!plan()}>
                <form
                  id="o-id-move-keys-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void check(kit());
                  }}
                >
                  <label class="field">
                    <span>{t("oId.moveKeysKit")}</span>
                    <input
                      ref={(element) => (input = element)}
                      type="password"
                      name="recovery-code"
                      autocomplete="off"
                      spellcheck="false"
                      class="mono"
                      value={kit()}
                      disabled={busy()}
                      onInput={(event) => setKit(event.currentTarget.value)}
                    />
                    <small>{t("oId.moveKeysKitHint")}</small>
                  </label>
                </form>
              </Match>
            </Switch>
            <Show when={refused()}>
              {(message) => (
                <p class="callout danger" role="alert">
                  {message()}
                </p>
              )}
            </Show>
            <Show when={error()}>
              {(current) => (
                <div class="callout danger" role="alert">
                  <OIdErrorMessage error={current()} />
                </div>
              )}
            </Show>
            <o-modal-actions class="exec-approval-actions">
              <button type="button" class="btn" disabled={busy()} onClick={close}>
                {t("common.cancel")}
              </button>
              <Show
                when={plan()}
                fallback={
                  <button
                    type="submit"
                    form="o-id-move-keys-form"
                    class="btn primary"
                    disabled={busy() || !kit().trim()}
                  >
                    {t("oId.moveKeysCheck")}
                  </button>
                }
              >
                {(current) => (
                  <button
                    type="button"
                    class="btn primary"
                    disabled={busy()}
                    onClick={() => void move(current())}
                  >
                    {t("oId.moveKeysMove")}
                  </button>
                )}
              </Show>
            </o-modal-actions>
          </div>
        </o-modal-dialog>
      );
    });
  });
}
