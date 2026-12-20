import "./owner-devices-dialog.css";
import { createSignal, For, Show } from "solid-js";
import type { GatewayBrowserClient } from "../../api/gateway.ts";
import { resolveControlUiPaths } from "../../app/browser.ts";
import { registerOIdDialogsEnglish } from "../../i18n/locales/en-o-id-dialogs.ts";
import { registerOIdEnglish } from "../../i18n/locales/en-o-id.ts";
import { shouldHandleNavigationClick } from "../../lib/navigation-click.ts";
import { AurotroneIdFeatureSignal } from "../../lib/o-id/feature-lifetime.ts";
import { ownerApprovalFor } from "../../lib/o-id/owner-approval-lifetime.ts";
import type { OwnerApproval, OwnerApprovalRequest } from "../../lib/o-id/owner-approval.ts";
import { AurotroneIdUiError } from "../../lib/o-id/ui-error.ts";
import { registerEnglishCatalog, t } from "../../lib/reactive/i18n.ts";
import { projectOwner } from "../../lib/reactive/projection.ts";
import { showToast } from "../../lib/toast.ts";
import { accessPageHref } from "../../pages/access/access-location.ts";
import { withPromiseModalHost } from "../promise-modal-host.ts";
import { IconButton } from "../solid/icon-button.tsx";
import { auroNameFromHostname } from "./auro-name.ts";
import { OIdErrorMessage } from "./error-message.tsx";
import { createOwnerDialogMotion } from "./owner-dialog-motion.ts";

registerEnglishCatalog(registerOIdDialogsEnglish);
registerEnglishCatalog(registerOIdEnglish);

function ApprovalRow(props: {
  request: OwnerApprovalRequest;
  auro: string;
  onDecide: (...args: Parameters<OwnerApproval["decide"]>) => void;
  onDevices: () => void;
  onClose: () => void;
}) {
  const [days, setDays] = createSignal("");
  const [comparedCode, setComparedCode] = createSignal("");
  const expiry = () => (days().trim() ? Number(days()) : null);
  const valid = () =>
    expiry() === null || (Number.isSafeInteger(expiry()) && expiry()! > 0 && expiry()! <= 3650);
  const inactive = () => props.request.expired || props.request.uncertain;
  return (
    <section class="o-id-approval__request">
      <strong class="o-id-approval__browser o-id-owner-enter">
        {props.request.label}
      </strong>
      <Show when={props.request.member}>
        {(member) => (
          <p class="o-id-devices__description">
            {t("oId.approvalMemberClaim", { member: member().name })}
            <br />
            {t("oId.approvalMemberRequest")}
            <Show when={member().email && member().email !== member().name}>
              <br />
              {member().email}
            </Show>
            <Show when={member().location}>
              <br />
              {t("oId.approvalReportedLocation", { location: member().location! })}
            </Show>
          </p>
        )}
      </Show>
      <Show when={!props.request.error && !props.request.expired}>
        <p class="o-id-devices__description o-id-owner-enter">
          {props.request.member
            ? t("oId.approvalMemberCompare", { member: props.request.member.name })
            : t("oId.approvalCompare")}
        </p>
      </Show>
      <Show when={!props.request.error && !props.request.expired && props.request.tools}>
        {(tools) => (
          <p class="o-id-devices__description o-id-owner-enter">
            {t("oId.approvalRunsTools", {
              device: props.request.label,
              auro: props.auro,
              surface:
                [...new Set([...tools().caps, ...tools().commands])].join(", ") ||
                t("oId.approvalNoTools"),
            })}
          </p>
        )}
      </Show>
      <Show when={props.request.expired && !props.request.uncertain}>
        <p class="o-id-devices__description">{t("oId.errorApprovalExpired")}</p>
      </Show>
      <Show when={!props.request.member && (props.request.code || !inactive())}>
        <div
          class={[
            "o-id-approval__number",
            { "o-id-approval__number--inactive": inactive() },
          ]}
          aria-live="polite"
        >
          <Show
            when={props.request.code}
            fallback={
              <span class="o-id-approval__waiting o-id-owner-enter">
                <span class="btn__spinner" aria-hidden="true" />
                {t("oId.approvalWaiting")}
              </span>
            }
          >
            {(code) => (
              <span class="o-id-owner-enter">
                {code().replace(/^(\d{3})(\d{3})$/, "$1 $2")}
              </span>
            )}
          </Show>
        </div>
      </Show>
      <Show when={!inactive()}>
        <Show when={props.request.member}>
          <label class="field">
            <span>{t("oId.approvalMemberCode")}</span>
            <input
              type="text"
              inputmode="numeric"
              maxlength="6"
              autocomplete="off"
              value={comparedCode()}
              onInput={(event) => setComparedCode(event.currentTarget.value)}
              disabled={props.request.busy}
            />
          </label>
        </Show>
        <Show when={!props.request.member}>
          <label class="o-id-approval__expiry o-id-owner-enter">
            <span>
              {t("oId.regenExpiry")}
              <small>{t("oId.regenExpiryHint")}</small>
            </span>
            <input
              type="number"
              min="1"
              max="3650"
              inputmode="numeric"
              value={days()}
              onInput={(event) => setDays(event.currentTarget.value)}
              disabled={props.request.busy}
            />
          </label>
        </Show>
        <o-modal-actions class="exec-approval-actions o-id-owner-enter">
          <button
            type="button"
            class="btn"
            disabled={props.request.busy}
            onClick={() => props.onDecide(props.request.id, false)}
          >
            {t(props.request.member ? "oId.approvalMemberDeny" : "oId.approvalDeny")}
          </button>
          <button
            type="button"
            class="btn primary"
            disabled={
              props.request.busy ||
              !props.request.code ||
              !valid() ||
              (Boolean(props.request.member) && comparedCode() !== props.request.code)
            }
            onClick={() => {
              const duration = expiry();
              props.onDecide(
                props.request.id,
                true,
                duration === null ? null : Math.floor(Date.now() / 1000) + duration * 86400,
                comparedCode(),
              );
            }}
          >
            {t(
              props.request.member
                ? "oId.approvalMemberApprove"
                : "oId.approvalApprove",
            )}
          </button>
        </o-modal-actions>
      </Show>
      <Show when={props.request.uncertain}>
        <o-modal-actions class="exec-approval-actions o-id-owner-enter">
          <Show
            when={props.request.memberDevice}
            fallback={
              <button type="button" class="btn primary" onClick={() => props.onDevices()}>
                {t("oId.yourDevices")}
              </button>
            }
          >
            {(device) => (
              <a
                class="btn primary"
                href={accessPageHref(resolveControlUiPaths(window.location.pathname)[0], {
                  member: device().accountId,
                  device: device().peerKey,
                })}
                onClick={(event) => {
                  if (shouldHandleNavigationClick(event)) {
                    props.onClose();
                  }
                }}
              >
                {t("oId.approvalMemberDevices")}
              </a>
            )}
          </Show>
        </o-modal-actions>
      </Show>
    </section>
  );
}

export function showOwnerApprovalDialog(params: {
  client: GatewayBrowserClient;
  onDevices: () => void;
}): Promise<void> {
  const owner = ownerApprovalFor(params.client);
  const lifetime = { signal: AurotroneIdFeatureSignal(), value: undefined };
  return withPromiseModalHost<void>(lifetime, (modal) => {
    modal.render(() => {
      const motion = createOwnerDialogMotion();
      const projection = owner ? projectOwner(owner, (value) => value.read()) : null;
      const decide = async (...args: Parameters<OwnerApproval["decide"]>) => {
        const outcome = await owner?.decide(...args);
        if (!outcome || modal.settled) {
          return;
        }
        const [, approve] = args;
        const message = !approve
          ? t("oId.approvalDenyUnconfirmed")
          : outcome.uncertain
            ? outcome.member
              ? t("oId.approvalMemberUncertain", { member: outcome.member.name })
              : t("oId.error_approval")
            : AurotroneIdUiError(outcome.error, "approval").message;
        showToast({ severity: "error", message });
      };
      return (
        <o-modal-dialog
          class="o-id-owner-dialog o-id-owner-dialog--approval"
          label={t("oId.approveNewDevice")}
          onModal-cancel={() => modal.finish(undefined)}
        >
          <div ref={motion.card} class="exec-approval-card o-id-devices">
            <h2 class="o-id-devices__title">
              <Show when={projection?.read().hostname} fallback={t("oId.approveNewDevice")}>
                {(hostname) =>
                  t("oId.approveNewDeviceFor", { auro: auroNameFromHostname(hostname()) })
                }
              </Show>
            </h2>
            <IconButton
              class="o-id-devices__close"
              icon="x"
              label={t("common.close")}
              tooltip={false}
              onClick={() => modal.finish(undefined)}
            />
            <Show when={!owner}>
              <p class="callout info o-id-owner-enter">
                {t("oId.approvalRequiresKey")}
              </p>
            </Show>
            <Show when={projection?.read().error}>
              {(message) => (
                <div class="o-id-devices__error o-id-owner-enter" role="alert">
                  <OIdErrorMessage error={AurotroneIdUiError(message(), "approvalRead")} />
                  <Show when={!projection?.read().requests.some((request) => request.uncertain)}>
                    <o-modal-actions class="exec-approval-actions">
                      <button type="button" class="btn primary" onClick={() => owner?.retry()}>
                        {t("common.retry")}
                      </button>
                    </o-modal-actions>
                  </Show>
                </div>
              )}
            </Show>
            <Show
              when={owner && !projection?.read().error && projection?.read().requests.length === 0}
            >
              <p class="o-id-devices__description o-id-approval__empty o-id-owner-enter">
                {t("oId.approvalEmpty")}
              </p>
            </Show>
            <For each={projection?.read().requests ?? []} keyed={(request) => request.id}>
              {(request) => (
                <ApprovalRow
                  request={request()}
                  auro={
                    auroNameFromHostname(projection?.read().hostname ?? "") ||
                    t("oId.yourAuro")
                  }
                  onDecide={(...args) => void decide(...args)}
                  onClose={() => modal.finish(undefined)}
                  onDevices={() => {
                    modal.finish(undefined);
                    params.onDevices();
                  }}
                />
              )}
            </For>
          </div>
        </o-modal-dialog>
      );
    });
  });
}
