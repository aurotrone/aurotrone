import { Show } from "solid-js";
import type { OIdUiError } from "../../lib/o-id/ui-error.ts";
import { t } from "../../lib/reactive/i18n.ts";

export function OIdErrorMessage(props: { error: OIdUiError }) {
  return (
    <>
      <div>{props.error.message}</div>
      <Show when={props.error.detail}>
        <details>
          <summary>{t("oId.technicalDetails")}</summary>
          <div style={{ "overflow-wrap": "anywhere" }}>{props.error.detail}</div>
        </details>
      </Show>
    </>
  );
}
