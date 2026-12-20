import "../../styles/secret-reveal.css";
import "./make-reachable-dialog.css";
import {
  createMemo,
  createSignal,
  Errored,
  For,
  Loading,
  Match,
  onSettled,
  Show,
  Switch,
} from "solid-js";
import type { GatewayBrowserClient } from "../../api/gateway.ts";
import { registerOIdDialogsEnglish } from "../../i18n/locales/en-o-id-dialogs.ts";
import { registerOIdEnglish } from "../../i18n/locales/en-o-id.ts";
import { requestOIdLinkCode } from "../../lib/o-id/account.ts";
import {
  announceOwnerDeviceKey,
  ensureOwnerDeviceSigner,
} from "../../lib/o-id/device-key.ts";
import { AurotroneIdFeatureSignal } from "../../lib/o-id/feature-lifetime.ts";
import type { RecoveryKitDetails } from "../../lib/o-id/kit-export.ts";
import {
  LINK_STEPS,
  runLinkSteps,
  watchRelay,
  type LinkStep,
  type LinkStepState,
} from "../../lib/o-id/link-steps.ts";
import { createOIdCeremony, linkCodePageUrl } from "../../lib/o-id/link.ts";
import type {
  OIdLinkPreparation,
  OIdPublication,
  OIdSignedIn,
  OIdStatusResult,
} from "../../lib/o-id/types.ts";
import { AurotroneIdUiError, type OIdUiError } from "../../lib/o-id/ui-error.ts";
import { registerEnglishCatalog, t } from "../../lib/reactive/i18n.ts";
import { showToast } from "../../lib/toast.ts";
import { showConfirmDialog } from "../confirm-dialog.ts";
import { handleCopyButton } from "../copy-button-state.ts";
import { withPromiseModalHost } from "../promise-modal-host.ts";
import { DialogHeader } from "../solid/dialog-header.tsx";
import { Icon } from "../solid/icon.tsx";
import { Tooltip } from "../solid/tooltip.tsx";
import { auroNameFromHostname } from "./auro-name.ts";
import { OIdErrorMessage } from "./error-message.tsx";
import { RecoveryKitForm } from "./recovery-kit-form.tsx";
import { RecoveryKitPanel } from "./recovery-kit-panel.tsx";
import { createSetupMotion } from "./setup-motion.ts";
import { profileNotice, SetupProfileNotice, type ProfileNotice } from "./setup-profile-notice.tsx";

function StepTooltip(props: { error: OIdUiError }) {
  return (
    <Tooltip class="o-id-steps__tooltip" placement="top-end" openOnClick>
      <button type="button" class="o-id-steps__info" aria-label={props.error.message}>
        <Icon name="info" />
      </button>
      <span slot="content" class="o-id-steps__tip">
        <span>{props.error.message}</span>
        <Show when={props.error.detail}>
          <code tabindex={props.error.detail.length > 160 ? 0 : undefined}>
            {props.error.detail}
          </code>
        </Show>
      </span>
    </Tooltip>
  );
}

registerEnglishCatalog(registerOIdDialogsEnglish);
registerEnglishCatalog(registerOIdEnglish);

type Step =
  | { kind: "name" }
  | { kind: "kit"; preparation: OIdLinkPreparation; details: RecoveryKitDetails }
  | { kind: "linking"; hostname: string }
  | { kind: "done"; hostname: string; publication: OIdPublication | null }
  | { kind: "failed"; hostname: string };

function stepOfKind<K extends Step["kind"]>(
  step: Step,
  kind: K,
): Extract<Step, { kind: K }> | false {
  if (step.kind !== kind) {
    return false;
  }
  // SAFETY: the discriminant was just compared with kind.
  return step as Extract<Step, { kind: K }>;
}

async function readRelayOnline(client: GatewayBrowserClient): Promise<boolean> {
  const result = await client.request<OIdStatusResult>("oId.status", {});
  const tunnel = result.status.tunnel;
  return result.status.state === "on" && tunnel?.state === "running" && tunnel.relayOnline === true;
}

function publicationError(publication: OIdPublication | null): OIdUiError {
  if (publication?.state === "failed") {
    const mapped = AurotroneIdUiError(publication, "setup");
    if (publication.retryable === true) {
      return { ...mapped, message: `${mapped.message} ${t("oId.setupRetrying")}` };
    }
    return ["unavailable", "registration_unavailable"].includes(publication.code)
      ? { ...mapped, message: t("oId.publicationStopped") }
      : mapped;
  }
  return {
    message: t(
      publication?.state === "needs_enrollment_code"
        ? "oId.doneNeedsLinkCode"
        : "oId.publicationPending",
    ),
    detail: "",
  };
}

type NameCheck = { name: string; accountTag: string; hostname: string; available: boolean };

function AddressMessage(props: { message: string; hostname: string }) {
  const address = () => `https://${props.hostname}`;
  return (
    <For each={props.message.split(address())}>
      {(part, index) => (
        <>
          <Show when={index() > 0}>
            <strong class="o-id-setup__address">{address()}</strong>
          </Show>
          {part}
        </>
      )}
    </For>
  );
}

const DEFAULT_AURO_NAME = "auro";

export function showMakeReachableDialog(params: {
  client: GatewayBrowserClient;
  loaderDomain: string;
  signedIn?: OIdSignedIn | null;
  linkProfile?: boolean;
}): Promise<boolean> {
  const ceremony = createOIdCeremony();
  const lifetime = { signal: AurotroneIdFeatureSignal(), value: false };
  return withPromiseModalHost<boolean>(lifetime, (modal) => {
    modal.render(() => {
      let copyLinkLabel!: HTMLSpanElement;
      const motion = createSetupMotion();
      onSettled(motion.observe);
      const [step, setStep] = createSignal<Step>({ kind: "name" });
      const [saved, setSaved] = createSignal(false);
      const [preparing, setPreparing] = createSignal(false);
      const [enrollmentCode, setEnrollmentCode] = createSignal("");
      const [name, setName] = createSignal(DEFAULT_AURO_NAME);
      const [check, setCheck] = createSignal<NameCheck | null>(null);
      const [nameError, setNameError] = createSignal<OIdUiError | null>(null);
      const [codeFromAccount, setCodeFromAccount] = createSignal(Boolean(params.signedIn));
      const [codeError, setCodeError] = createSignal<OIdUiError | null>(null);
      const [closeAttempt, setCloseAttempt] = createSignal<{ result: Promise<boolean> }>();
      const [profile, setProfile] = createSignal<ProfileNotice | null>(null);
      const closeResult = createMemo(() => closeAttempt()?.result.then(() => null) ?? null);
      const nameRequest = () => ({
        enrollmentCode: enrollmentCode().trim(),
        name: name().trim().toLowerCase(),
      });
      const checkName = async (code = enrollmentCode()) => {
        setCheck(null);
        setNameError(null);
        if (!code.trim() || !nameRequest().name) {
          return;
        }
        try {
          setCheck(
            await params.client.request<NameCheck>("oId.authority", {
              action: "check_name",
              ...nameRequest(),
              enrollmentCode: code.trim(),
            }),
          );
        } catch (error) {
          setNameError(AurotroneIdUiError(error, "setup"));
        }
      };
      const fillCodeFromAccount = async (signedIn: OIdSignedIn) => {
        try {
          const code = await requestOIdLinkCode(params.client, signedIn);
          setEnrollmentCode(code);
          await checkName(code);
        } catch (error) {
          setCodeFromAccount(false);
          setCodeError(AurotroneIdUiError(error, "linkCode"));
        }
      };
      const signedIn = params.signedIn;
      onSettled(() => {
        if (signedIn) {
          void fillCodeFromAccount(signedIn);
        }
      });
      let prepareRunning = false;
      const prepare = async () => {
        if (prepareRunning || modal.settled) {
          return;
        }
        prepareRunning = true;
        setPreparing(true);
        setNameError(null);
        try {
          const preparation = await params.client.request<OIdLinkPreparation>(
            "oId.authority",
            { action: "prepare", ...nameRequest() },
          );
          if (modal.settled) {
            return;
          }
          const kit = await ceremony.createKit();
          if (modal.settled) {
            ceremony.discard();
            return;
          }
          const owner = params.signedIn?.email ?? params.signedIn?.name ?? null;
          setSaved(false);
          setStep({
            kind: "kit",
            preparation,
            details: { kit, hostname: preparation.hostname, owner, createdAt: new Date() },
          });
        } catch (error) {
          setNameError(AurotroneIdUiError(error, "setup"));
        } finally {
          prepareRunning = false;
          setPreparing(false);
        }
      };
      const finish = (linked: boolean) => {
        ceremony.discard();
        modal.finish(linked);
      };
      const [linkStates, setLinkStates] = createSignal<Record<LinkStep, LinkStepState>>(
        // SAFETY: fromEntries over every LINK_STEPS id builds a complete record.
        Object.fromEntries(LINK_STEPS.map((id) => [id, { state: "waiting" }])) as Record<
          LinkStep,
          LinkStepState
        >,
      );
      const reportStep = (id: LinkStep, state: LinkStepState) =>
        setLinkStates((current) => ({ ...current, [id]: state }));
      const link = async (preparation: OIdLinkPreparation) => {
        if (modal.settled) {
          return;
        }
        setStep({ kind: "linking", hostname: preparation.hostname });
        let signed: Awaited<ReturnType<typeof ceremony.sign>> | undefined;
        let profileLink: string | null = null;
        try {
          const publication = await runLinkSteps(
            {
              sign: async () => {
                const device = await ensureOwnerDeviceSigner(preparation.auro_id);
                lifetime.signal?.throwIfAborted();
                signed = await ceremony.sign(preparation, device, t("oId.thisBrowser"));
                ceremony.discard();
              },
              commit: async () => {
                lifetime.signal?.throwIfAborted();
                const idToken = params.linkProfile ? params.signedIn?.idToken : undefined;
                const result = await params.client.request<{
                  publication: OIdPublication | null;
                  profileLink?: string | null;
                }>("oId.authority", {
                  action: "commit",
                  ...signed,
                  enrollmentCode: nameRequest().enrollmentCode,
                  ...(idToken ? { idToken } : {}),
                });
                announceOwnerDeviceKey();
                profileLink = result.profileLink ?? null;
                return result.publication;
              },
            },
            { notPublished: (outcome) => publicationError(outcome).message },
            reportStep,
          );
          if (params.linkProfile) {
            setProfile(profileNotice(profileLink));
          }
          setStep({ kind: "done", hostname: preparation.hostname, publication });
          void watchRelay(
            {
              relayOnline: () => readRelayOnline(params.client),
              sleep: (ms) =>
                new Promise((resolve) => {
                  setTimeout(resolve, ms);
                }),
              active: () => !modal.settled && !lifetime.signal?.aborted,
              now: () => Date.now(),
            },
            t("oId.stepRelayOffline"),
            reportStep,
          );
        } catch (error) {
          ceremony.discard();
          if (!modal.settled) {
            setStep({ kind: "failed", hostname: preparation.hostname });
            showToast({ severity: "error", message: AurotroneIdUiError(error, "setup").message });
          }
        }
      };
      const progress = () => {
        const current = step();
        return current.kind === "linking" || current.kind === "done" || current.kind === "failed"
          ? current
          : false;
      };
      const stepError = (id: LinkStep): OIdUiError | null => {
        const current = step();
        const state = linkStates()[id];
        if (
          current.kind === "done" &&
          id === "reserve" &&
          current.publication?.state !== "published"
        ) {
          return publicationError(current.publication);
        }
        return "message" in state ? { message: state.message, detail: "" } : null;
      };
      const needsAttention = () =>
        profile() !== null ||
        LINK_STEPS.some((id) => ["warning", "failed"].includes(linkStates()[id].state));
      const requestClose = async () => {
        if (step().kind === "linking" || modal.settled) {
          return;
        }
        if (step().kind === "kit") {
          const result = showConfirmDialog({
            title: t("common.cancel"),
            message: t("oId.kitBody"),
            confirmLabel: t("common.cancel"),
            cancelLabel: t("common.back"),
            signal: lifetime.signal,
          });
          setCloseAttempt({ result });
          try {
            if (!(await result)) {
              return;
            }
          } catch {
            return;
          }
        }
        if (!modal.settled) {
          finish(step().kind === "done");
        }
      };
      const cancel = (event: Event) => {
        event.preventDefault();
        void requestClose();
      };
      return (
        <o-modal-dialog
          class="o-id-setup-dialog"
          label={t("oId.dialogTitle")}
          description={t("oId.dialogDescription")}
          onModal-cancel={cancel}
        >
          <div
            class="oc-dialog o-id-setup"
            data-noclose={step().kind === "kit" || step().kind === "linking" ? "" : undefined}
          >
            <DialogHeader
              title={t("oId.dialogTitle")}
              description={
                step().kind === "name" && codeFromAccount()
                  ? t("oId.signedInLinkCode", {
                      account: signedIn?.email ?? t("oId.accountFallback"),
                    })
                  : undefined
              }
              onClose={() => void requestClose()}
              closeDisabled={step().kind === "kit" || step().kind === "linking"}
            />
            <div
              class="oc-dialog__body"
              ref={motion.body}
              data-step={
                progress()
                  ? "progress"
                  : step().kind === "name" && !codeFromAccount()
                    ? "manual"
                    : step().kind
              }
            >
              <Switch>
                <Match when={step().kind === "name"}>
                  <Show when={!codeFromAccount()}>
                    <div class="o-id-setup__field">
                      <label for="o-id-link-code">{t("oId.enrollmentCode")}</label>
                      <div class="o-id-setup__inline">
                        <input
                          id="o-id-link-code"
                          class="settings-input"
                          type="text"
                          autocomplete="off"
                          spellcheck="false"
                          disabled={preparing()}
                          value={enrollmentCode()}
                          aria-describedby="o-id-code-status"
                          onInput={(event) => {
                            setEnrollmentCode(event.currentTarget.value);
                            setCheck(null);
                          }}
                          onChange={() => void checkName()}
                        />
                        <a
                          class="btn"
                          href={linkCodePageUrl(params.loaderDomain)}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {t("oId.getLinkCode")}
                        </a>
                      </div>
                      <div
                        id="o-id-code-status"
                        ref={motion.slot}
                        class={["o-id-setup__status", { "is-error": Boolean(codeError()) }]}
                        role="status"
                      >
                        <Show when={codeError()} fallback={t("oId.enrollmentCodeHint")}>
                          {(error) => <OIdErrorMessage error={error()} />}
                        </Show>
                      </div>
                    </div>
                  </Show>
                  <div class="o-id-setup__field">
                    <label for="o-id-auro-name">{t("oId.auroName")}</label>
                    <input
                      id="o-id-auro-name"
                      class="settings-input"
                      type="text"
                      autocomplete="off"
                      spellcheck="false"
                      maxlength={57}
                      disabled={preparing()}
                      value={name()}
                      aria-describedby="o-id-name-status"
                      aria-invalid={nameError() || check()?.available === false ? "true" : "false"}
                      onInput={(event) => {
                        setName(event.currentTarget.value);
                        setCheck(null);
                        setNameError(null);
                      }}
                      onChange={() => void checkName()}
                    />
                    <div
                      id="o-id-name-status"
                      ref={motion.slot}
                      class={[
                        "o-id-setup__status",
                        { "is-error": Boolean(nameError()) || check()?.available === false },
                      ]}
                      role="status"
                    >
                      <Show
                        when={nameError()}
                        fallback={
                          <Show when={check()} fallback={t("oId.auroNameHint")}>
                            {(checked) => (
                              <span>
                                <Show
                                  when={checked().available}
                                  fallback={t("oId.nameTaken", { host: checked().hostname })}
                                >
                                  <AddressMessage
                                    message={t("oId.nameAvailable", {
                                      host: checked().hostname,
                                    })}
                                    hostname={checked().hostname}
                                  />
                                </Show>
                              </span>
                            )}
                          </Show>
                        }
                      >
                        {(error) => <OIdErrorMessage error={error()} />}
                      </Show>
                    </div>
                  </div>
                  <o-modal-actions>
                    <button type="button" class="btn" onClick={() => void requestClose()}>
                      {t("common.cancel")}
                    </button>
                    <button
                      type="button"
                      class="btn primary"
                      disabled={
                        preparing() ||
                        !nameRequest().enrollmentCode ||
                        !nameRequest().name ||
                        check()?.available === false
                      }
                      onClick={() => void prepare()}
                    >
                      <Show when={preparing()}>
                        <Icon name="loaderCircle" class="o-id-setup__spinner" />
                      </Show>
                      {t("oId.continue")}
                    </button>
                  </o-modal-actions>
                </Match>
                <Match when={stepOfKind(step(), "kit")}>
                  {(kitStep) => (
                    <>
                      <div class="o-id-kit__lead">
                        <p>
                          <strong>{t("oId.kitTitle")}</strong>
                        </p>
                        <p>{t("oId.kitBody")}</p>
                      </div>
                      <RecoveryKitForm
                        details={kitStep().details}
                        accountEmail={params.signedIn?.email}
                        saved={saved()}
                        onContinue={() => void link(kitStep().preparation)}
                      >
                        <RecoveryKitPanel
                          details={kitStep().details}
                          accountEmail={params.signedIn?.email}
                          saved={saved()}
                          onSaved={setSaved}
                        />
                        <Loading on={closeAttempt()}>
                          <Errored
                            fallback={(error) => (
                              <div class="callout danger" role="alert">
                                <OIdErrorMessage
                                  error={AurotroneIdUiError(error(), "setup")}
                                />
                              </div>
                            )}
                          >
                            {closeResult()}
                          </Errored>
                        </Loading>
                        <o-modal-actions>
                          <button type="button" class="btn" onClick={() => void requestClose()}>
                            {t("common.cancel")}
                          </button>
                          <button type="submit" class="btn primary" disabled={!saved()}>
                            {t("oId.continue")}
                          </button>
                        </o-modal-actions>
                      </RecoveryKitForm>
                    </>
                  )}
                </Match>
                <Match when={progress()}>
                  {(current) => (
                    <>
                      <div role="status" aria-live="polite">
                        <Show when={current().kind !== "failed"}>
                          <p class="o-id-linking__title">
                            <Show
                              when={current().kind === "done"}
                              fallback={t("oId.linkingTitle", {
                                name: auroNameFromHostname(current().hostname),
                              })}
                            >
                              <AddressMessage
                                message={t("oId.doneBody", { host: current().hostname })}
                                hostname={current().hostname}
                              />
                            </Show>
                          </p>
                        </Show>
                        <ol class="o-id-steps">
                          <For each={LINK_STEPS}>
                            {(id) => {
                              const state = () => linkStates()[id].state;
                              const error = createMemo(() => stepError(id));
                              const tooltip = () => {
                                const value = error();
                                return state() === "warning" ? value : null;
                              };
                              return (
                                <li class="o-id-steps__item" data-state={state()}>
                                  <span class="o-id-steps__label">
                                    {t(`oId.step_${id}`, {
                                      name: auroNameFromHostname(current().hostname),
                                      host: current().hostname,
                                    })}
                                  </span>
                                  <span class="o-id-steps__mark" ref={motion.mark}>
                                    <Show
                                      when={tooltip()}
                                      fallback={
                                        <Icon
                                          name={
                                            state() === "done"
                                              ? "check"
                                              : state() === "running"
                                                ? "loaderCircle"
                                                : state() === "waiting"
                                                  ? "circleDashed"
                                                  : state() === "failed"
                                                    ? "circleAlert"
                                                    : "info"
                                          }
                                          class={
                                            state() === "running"
                                              ? "o-id-setup__spinner"
                                              : undefined
                                          }
                                        />
                                      }
                                    >
                                      {(value) => <StepTooltip error={value()} />}
                                    </Show>
                                  </span>
                                </li>
                              );
                            }}
                          </For>
                        </ol>
                      </div>
                      <Show when={current().kind === "done" && profile()}>
                        {(notice) => (
                          <SetupProfileNotice
                            notice={notice()}
                            client={params.client}
                            active={() => !modal.settled}
                            onChange={setProfile}
                          />
                        )}
                      </Show>
                      <o-modal-actions>
                        <Show when={stepOfKind(step(), "done")}>
                          {(done) => (
                            <Show when={done().publication?.state === "published"}>
                              <button
                                type="button"
                                class="btn"
                                onClick={(event) =>
                                  void handleCopyButton(
                                    event,
                                    `https://${done().hostname}`,
                                    t("oId.copyRemoteLink"),
                                    { label: copyLinkLabel },
                                  )
                                }
                              >
                                <Icon name="link" />
                                <span ref={(element) => (copyLinkLabel = element)}>
                                  {t("oId.copyRemoteLink")}
                                </span>
                              </button>
                            </Show>
                          )}
                        </Show>
                        <button
                          type="button"
                          class={["btn", { primary: !needsAttention() }]}
                          disabled={current().kind === "linking"}
                          onClick={() => void requestClose()}
                        >
                          {t(needsAttention() ? "common.close" : "oId.done")}
                        </button>
                      </o-modal-actions>
                    </>
                  )}
                </Match>
              </Switch>
            </div>
          </div>
        </o-modal-dialog>
      );
    });
  }).finally(() => ceremony.discard());
}
