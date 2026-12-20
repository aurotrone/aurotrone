import "../../styles/exec-approval-card.css";
import { createSignal, onSettled, Show } from "solid-js";
import type { GatewayBrowserClient } from "../../api/gateway.ts";
import { registerOIdDialogsEnglish } from "../../i18n/locales/en-o-id-dialogs.ts";
import { registerOIdEnglish } from "../../i18n/locales/en-o-id.ts";
import { AurotroneIdFeatureSignal } from "../../lib/o-id/feature-lifetime.ts";
import { AurotroneIdUiError, type OIdUiError } from "../../lib/o-id/ui-error.ts";
import { registerEnglishCatalog, t } from "../../lib/reactive/i18n.ts";
import { listen } from "../../lib/reactive/listener.ts";
import { showToast } from "../../lib/toast.ts";
import { withPromiseModalHost } from "../promise-modal-host.ts";
import { clawNameFromHostname } from "./claw-name.ts";
import { OIdErrorMessage } from "./error-message.tsx";

registerEnglishCatalog(registerOIdDialogsEnglish);
registerEnglishCatalog(registerOIdEnglish);

export type UnlinkPreview = {
  claw_id: string;
  hostname: string;
  people: number;
  devices: number;
  ownerDevices: number;
  memberDevices: number;
  nodes: number;
};

type UnlinkResult = {
  hostname: string;
  discovery: "confirmed" | "local_only" | "pending" | "refused" | "unconfigured";
  discoveryCode?: string;
  followUpError?: string;
};

export function unlinkLosesAccess(preview: Pick<UnlinkPreview, "people" | "devices">): string {
  return t("oId.unlinkLosesAccess", {
    people:
      preview.people === 1
        ? t("oId.unlinkPeopleOne")
        : t("oId.unlinkPeopleMany", { count: String(preview.people) }),
    devices:
      preview.devices === 1
        ? t("oId.unlinkDevicesOne")
        : t("oId.unlinkDevicesMany", { count: String(preview.devices) }),
  });
}

export function showUnlinkDialog(params: {
  client: GatewayBrowserClient;
  hostname: string;
}): Promise<boolean> {
  const feature = AurotroneIdFeatureSignal();
  if (feature.aborted) {
    return Promise.resolve(false);
  }
  return withPromiseModalHost<boolean>(undefined, (modal) => {
    modal.render(() => {
      const [preview, setPreview] = createSignal<UnlinkPreview | null>(null);
      const [busy, setBusy] = createSignal(true);
      const [error, setError] = createSignal<OIdUiError | null>(null);
      let unlinking = false;
      onSettled(() => {
        const stopFeature = listen(
          feature,
          "abort",
          () => {
            if (!unlinking) {
              modal.finish(false);
            }
          },
          { once: true },
        );
        params.client
          .request<UnlinkPreview>("oId.authority", { action: "unlink_preview" })
          .then(
            (result) => {
              if (!modal.settled) {
                setPreview(result);
              }
            },
            (cause: unknown) => {
              if (!modal.settled) {
                setError(AurotroneIdUiError(cause, "setup"));
              }
            },
          )
          .finally(() => setBusy(false));
        return stopFeature;
      });

      const unlink = async (clawId: string) => {
        unlinking = true;
        setBusy(true);
        setError(null);
        let result: UnlinkResult;
        try {
          result = await params.client.request<UnlinkResult>("oId.authority", {
            action: "unlink",
            clawId,
          });
        } catch (cause) {
          setError(AurotroneIdUiError(cause, "unlink"));
          return;
        } finally {
          unlinking = false;
          setBusy(false);
        }
        const done = t("oId.unlinkDone", { host: result.hostname });
        const description =
          result.followUpError !== undefined
            ? t("oId.unlinkFollowUpFailed")
            : result.discovery === "pending"
              ? t("oId.unlinkPending")
              : result.discovery === "refused"
                ? t("oId.unlinkRefused")
                : undefined;
        showToast(
          description === undefined
            ? {
                severity: "success",
                message: done,
                ...(result.discovery === "local_only"
                  ? { description: t("oId.unlinkLocalOnly") }
                  : {}),
              }
            : {
                severity: "warning",
                message: done,
                description,
                ...(result.followUpError === undefined ? {} : { detail: result.followUpError }),
              },
        );
        modal.finish(true);
      };

      const close = (event?: Event) => {
        if (unlinking) {
          event?.preventDefault();
          return;
        }
        modal.finish(false);
      };

      const host = () => preview()?.hostname ?? params.hostname;
      return (
        <o-modal-dialog label={t("oId.unlinkFromOId")} onModal-cancel={close}>
          <div class="exec-approval-card o-id-unlink">
            <h2>{t("oId.unlinkTitle", { host: host() })}</h2>
            <Show
              when={preview()}
              fallback={
                <Show when={!error()}>
                  <p class="muted" role="status">
                    {t("oId.unlinkLoading")}
                  </p>
                </Show>
              }
            >
              {(current) => (
                <ul class="o-id-unlink__warning" data-testid="o-id-unlink-warning">
                  <li>{unlinkLosesAccess(current())}</li>
                  <li>{t("oId.unlinkAddressStops", { host: current().hostname })}</li>
                  <li>
                    {t("oId.unlinkNameRetired", {
                      name: clawNameFromHostname(current().hostname),
                    })}
                  </li>
                  <li>{t("oId.unlinkLocalStays")}</li>
                </ul>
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
              <button type="button" class="btn" disabled={busy() && unlinking} onClick={close}>
                {t("common.cancel")}
              </button>
              <button
                type="button"
                class="btn danger"
                disabled={busy() || !preview()}
                onClick={() => {
                  const current = preview();
                  if (current) {
                    void unlink(current.claw_id);
                  }
                }}
              >
                {t("oId.unlinkConfirm")}
              </button>
            </o-modal-actions>
          </div>
        </o-modal-dialog>
      );
    });
  });
}
