import type { JSX } from "@solidjs/web";
import { createSignal, onSettled } from "solid-js";
import { registerOIdDialogsEnglish } from "../../i18n/locales/en-o-id-dialogs.ts";
import type { RecoveryKitDetails } from "../../lib/o-id/kit-export.ts";
import { registerEnglishCatalog, t } from "../../lib/reactive/i18n.ts";
import { listen } from "../../lib/reactive/listener.ts";
import { clawNameFromHostname } from "./claw-name.ts";
import { OnePasswordKitSave } from "./onepassword-kit-save.tsx";

registerEnglishCatalog(registerOIdDialogsEnglish);

export function RecoveryKitForm(props: {
  details: RecoveryKitDetails;
  accountEmail?: string | null;
  saved: boolean;
  onContinue: () => void;
  children: JSX.Element;
}) {
  let retired = false;
  const submitTask = new MessageChannel();
  onSettled(() => {
    const stop = listen(submitTask.port1, "message", () => props.onContinue(), { once: true });
    submitTask.port1.start();
    return () => {
      retired = true;
      stop();
      submitTask.port1.close();
      submitTask.port2.close();
    };
  });
  return (
    <>
      <OnePasswordKitSave details={props.details} accountEmail={props.accountEmail} />
      <form
        id="o-recovery-kit"
        name="o-recovery-kit"
        aria-label={t("oId.kitTitle")}
        onSubmit={(event) => {
          event.preventDefault();
          if (retired || !props.saved) {
            return;
          }
          retired = true;
          submitTask.port2.postMessage(null);
        }}
      >
        {props.children}
      </form>
    </>
  );
}

export function RecoveryAccountField(props: { accountEmail?: string | null; hostname: string }) {
  let input!: HTMLInputElement;
  onSettled(() => () => {
    input.value = "";
    input.defaultValue = "";
  });
  return (
    <label class="oc-dialog__row">
      <span class="oc-dialog__row-label">{t("oId.kitAccount")}</span>
      <input
        ref={(element) => (input = element)}
        id="o-recovery-kit-username"
        class="o-id-kit__account"
        name="username"
        type="text"
        autocomplete="username"
        readonly
        value={
          props.accountEmail ||
          t("oId.kitAccountFallback", { name: clawNameFromHostname(props.hostname) })
        }
      />
    </label>
  );
}

export function RecoveryCodeField(props: { code: string }) {
  const [shown, setShown] = createSignal(false);
  let input!: HTMLInputElement;
  onSettled(() => () => {
    input.value = "";
    input.defaultValue = "";
    input.type = "password";
  });
  return (
    <div class="field">
      <label for="o-recovery-kit-password">{t("oId.kitRecoveryCode")}</label>
      <div class="row">
        <input
          ref={(element) => (input = element)}
          id="o-recovery-kit-password"
          name="password"
          class="settings-input secret-reveal__code o-id-kit__secret"
          type={shown() ? "text" : "password"}
          autocomplete="new-password"
          readonly
          spellcheck="false"
          value={props.code}
        />
        <button
          type="button"
          class="btn btn--sm"
          aria-controls="o-recovery-kit-password"
          onClick={() => setShown((value) => !value)}
        >
          {t(shown() ? "oId.kitHideCode" : "oId.kitShowCode")}
        </button>
      </div>
      <p class="muted">{t("oId.kitPasswordManagerHint")}</p>
    </div>
  );
}
