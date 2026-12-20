import { createSignal, onSettled } from "solid-js";
import type { RecoveryKitDetails } from "../../lib/o-id/kit-export.ts";
import { mountOnePasswordKit } from "../../lib/o-id/onepassword-save.ts";
import { t } from "../../lib/reactive/i18n.ts";
import { clawNameFromHostname } from "./claw-name.ts";

export function OnePasswordKitSave(props: {
  details: RecoveryKitDetails;
  accountEmail?: string | null;
}) {
  const [enabled, setEnabled] = createSignal(false);
  let host!: HTMLDivElement;
  onSettled(() => {
    const name = clawNameFromHostname(props.details.hostname);
    const url = `https://${props.details.hostname}`;
    return mountOnePasswordKit(
      host,
      {
        title: t("oId.kitAccountFallback", { name }),
        username: props.accountEmail || t("oId.kitAccountFallback", { name }),
        code: props.details.kit.text,
        url,
        notes: t("oId.kitOnePasswordNotes", {
          url,
          id: props.details.kit.rootFingerprint,
        }),
      },
      setEnabled,
    );
  });
  return (
    <div class="secret-reveal__body" hidden={!enabled()}>
      <div ref={(element) => (host = element)} />
      <p class="secret-reveal__note">{t("oId.kitOtherPasswordManagers")}</p>
    </div>
  );
}
