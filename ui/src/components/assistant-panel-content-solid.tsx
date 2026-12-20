import { createMemo, onSettled } from "solid-js";
import type { RouteId } from "../app-route-paths.ts";
import type { ApplicationContext } from "../app/context.ts";
import { projectSource } from "../lib/reactive/projection.ts";
import { defineSolidBridge, type SolidBridgeElement } from "../lib/solid-bridge.ts";
import {
  buildHomeWorkContext,
  subscribeChatWorkContext,
  type ChatWorkContext,
} from "../pages/chat/chat-work-context.ts";
import {
  custodianSessionStore,
  type CustodianSessionStore,
} from "../pages/custodian/custodian-session-store.ts";
import type { JSX as SolidJSX } from "../types/solid-elements.d.ts";
import "../pages/custodian/custodian-surface.tsx";
import { HomeSession } from "./home-session-solid.tsx";
import "../styles/assistant-panel-content.css";

type Props = {
  active: boolean;
  destination: "home" | "custodian" | "session";
  sessionKey: string;
  agentId: string;
  sessionContext?: ChatWorkContext;
  context?: ApplicationContext;
  pageRouteId: RouteId;
  pageSessionKey: string;
  pageAgentId: string;
  store?: CustodianSessionStore;
  onStore?: (store: CustodianSessionStore) => void;
};
function ActiveCustodian(props: {
  store: CustodianSessionStore;
  variant: CustodianSessionStore["activeVariant"];
}) {
  onSettled(() => {
    void props.store.refreshTranscriptIfIdle();
  });
  return (
    <o-custodian-surface
      prop:store={props.store}
      prop:onboarding={props.variant === "onboarding"}
      prop:newAgentIntent={props.variant === "new-agent"}
    />
  );
}

export const AssistantPanelContent = defineSolidBridge<Props>(
  "o-assistant-panel-content",
  (props): SolidJSX.Element => {
    const store = () => props.store ?? custodianSessionStore;
    const projection = createMemo(() =>
      projectSource(
        { store: store(), context: props.context },
        {
          read: (source) => source,
          subscribe: (source, notify) => {
            const stops = [
              source.store.subscribe(notify),
              source.context && subscribeChatWorkContext(source.context, notify),
              source.context?.sessions.subscribe(notify),
              source.context?.agents.subscribe(notify),
              source.context?.gateway.subscribe(notify),
            ];
            return () => stops.forEach((stop) => stop?.());
          },
          equality: "revision",
        },
      ),
    );
    onSettled(() => props.onStore?.(store()));
    const variant = () => projection().read().store.activeVariant;
    const showConversation = createMemo(() => props.destination !== "custodian");
    const workContext = createMemo(() => {
      const current = projection().read().context;
      return (
        current &&
        buildHomeWorkContext(current, props.pageRouteId, props.pageSessionKey, props.pageAgentId)
      );
    });
    return (
      <>
        {props.active &&
          (showConversation() ? (
            <HomeSession
              sessionKey={props.sessionKey}
              agentId={props.agentId}
              homeDock={props.destination === "home"}
              workContext={workContext()}
              workContextAttachment={props.sessionContext}
            />
          ) : (
            <ActiveCustodian store={store()} variant={variant()} />
          ))}
      </>
    );
  },
  {
    properties: {
      active: { default: false, type: Boolean },
      destination: { default: "custodian", reflect: true },
      sessionKey: { default: "" },
      agentId: { default: "" },
      sessionContext: { default: undefined, attribute: false },
      context: { default: undefined, attribute: false },
      pageRouteId: { default: "chat" },
      pageSessionKey: { default: "" },
      pageAgentId: { default: "" },
      store: { default: undefined, attribute: false },
      onStore: { default: undefined, attribute: false },
    },
  },
);

declare global {
  interface HTMLElementTagNameMap {
    "o-assistant-panel-content": SolidBridgeElement<Props>;
  }
}

declare module "@solidjs/web" {
  namespace JSX {
    type AssistantElementAttributes<Tag extends keyof HTMLElementTagNameMap> = HTMLAttributes<
      HTMLElementTagNameMap[Tag]
    > &
      Properties<HTMLElementTagNameMap[Tag]>;

    interface IntrinsicElements {
      "o-assistant-panel-content": AssistantElementAttributes<"o-assistant-panel-content"> & {
        "prop:sessionContext"?: Props["sessionContext"];
        "prop:context"?: Props["context"];
        "prop:store"?: Props["store"];
        "prop:onStore"?: Props["onStore"];
      };
      "o-custodian-surface": AssistantElementAttributes<"o-custodian-surface"> & {
        "prop:store"?: HTMLElementTagNameMap["o-custodian-surface"]["store"];
        "prop:historyContent"?: HTMLElementTagNameMap["o-custodian-surface"]["historyContent"];
        "prop:channelOnboardingContent"?: HTMLElementTagNameMap["o-custodian-surface"]["channelOnboardingContent"];
      };
    }
  }
}
