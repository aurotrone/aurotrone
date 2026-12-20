import type { JSX } from "@solidjs/web";
import type { ControlUiSessionPullRequest } from "../../../src/gateway/control-ui-contract.js";
import type { ControlUiSurfaceProps } from "../../../src/plugin-sdk/control-ui.js";
import type { AuroHubRecommendation } from "../../../src/shared/aurohub-recommendations.js";
import type { ApplicationGateway } from "../app/gateway.ts";
import type { LobsterPetProps } from "../components/lobster-pet-contract.ts";
import type { MascotMood } from "../components/mascot-pose.ts";
import type { MessageActionDetails } from "../pages/chat/components/chat-message-markdown.types.ts";
export type { JSX } from "@solidjs/web";

type LegacyAttributes<T extends HTMLElement> = JSX.HTMLAttributes<T> & JSX.Properties<T>;
type DockElementAttributes = JSX.HTMLAttributes<HTMLElement> & {
  [key: `prop:${string}`]: unknown;
};
type Tooltip = HTMLElementTagNameMap["o-tooltip"];

export type ElementProperties<T> = { [Key in keyof T as `prop:${string & Key}`]?: T[Key] };
type ChatCiProperties = {
  gateway?: ApplicationGateway;
  pullRequest?: ControlUiSessionPullRequest;
  sessionKey: string;
  presented: boolean;
  inline?: boolean;
  controls?: {
    readonly elements: ReadonlySet<HTMLElement>;
    ref(this: void): (element: HTMLElement) => void;
  };
};
type PluginViewProperties = {
  [Surface in keyof ControlUiSurfaceProps]: {
    "prop:surface": Surface;
    "prop:props": ControlUiSurfaceProps[Surface];
  };
}[keyof ControlUiSurfaceProps];

declare module "@solidjs/web" {
  namespace JSX {
    interface EventHandlersElement<T> {
      "onAurotrone-composer-dismiss-invocations"?: EventHandlerUnion<T, CustomEvent>;
    }
    interface ExplicitProperties {
      messageActions: MessageActionDetails | null | undefined;
    }
    interface IntrinsicElements {
      "o-activity-page": HTMLAttributes<HTMLElement>;
      "o-cron-scratch-editor": HTMLAttributes<HTMLElement>;
      "o-ip-location": HTMLAttributes<HTMLElement>;
      "o-home-session": HTMLAttributes<HTMLElement>;
      "o-session-owner-chip": HTMLAttributes<HTMLElement> & {
        size?: "row" | "header";
        attribution?: "created" | "owned" | "archived";
      };
      "o-elapsed-time": HTMLAttributes<HTMLElement>;
      "o-chat-tool-output": HTMLAttributes<HTMLElement>;
      "o-chat-sent-comments": HTMLAttributes<HTMLElement>;
      "o-chat-sources": HTMLAttributes<HTMLElement>;
      "o-chat-summary-automations": HTMLAttributes<HTMLElement>;
      "o-chat-details-progress": HTMLAttributes<HTMLElement>;
      "o-microphone-activity": HTMLAttributes<HTMLElement>;
      "o-chat-tool-content": HTMLAttributes<HTMLElement>;
      "o-chat-tool-raw": HTMLAttributes<HTMLElement>;
      "o-chat-tool-outcome": HTMLAttributes<HTMLElement>;
      "o-chat-tool-card": HTMLAttributes<HTMLElement>;
      "o-chat-tool-icon": HTMLAttributes<HTMLElement>;
      "o-chat-tool-reviews": HTMLAttributes<HTMLElement>;
      "o-chat-tool-review-outcome": HTMLAttributes<HTMLElement>;
      "o-custodian-setup-card": HTMLAttributes<HTMLElement>;
      "o-agent-memory-panel": HTMLAttributes<HTMLElement>;
      "o-chat-ci-details": HTMLAttributes<HTMLElement> &
        ElementProperties<ChatCiProperties & { menuControls?: boolean }>;
      "o-chat-ci-automation": HTMLAttributes<HTMLElement> &
        ElementProperties<ChatCiProperties & { sessionId: string; menuPresentation?: boolean }>;
      "o-panel-empty-state": HTMLAttributes<HTMLElement>;
      "o-panel-loading-skeleton": HTMLAttributes<HTMLElement> & {
        compact?: string;
        overlay?: string;
      };
      "o-terminal-panel": DockElementAttributes & { fullscreen?: boolean };
      "o-browser-panel": DockElementAttributes;
      "o-link-reader-panel": DockElementAttributes;
      "o-appearance-background": HTMLAttributes<HTMLElement>;
      "o-config-page": HTMLAttributes<HTMLElement>;
      "o-sidebar-update-card": HTMLAttributes<HTMLElement>;
      "o-native-chrome-setup": HTMLAttributes<HTMLElement>;
      "o-theme-brand-icon": HTMLAttributes<HTMLElement>;
      "o-mcp-app-context-strip": HTMLAttributes<HTMLElement>;
      "o-mcp-app-panel": HTMLAttributes<HTMLElement>;
      "o-meeting-capture-settings": HTMLAttributes<HTMLElement>;
      "o-session-storage-settings": HTMLAttributes<HTMLElement>;
      "o-talk-settings": HTMLAttributes<HTMLElement>;
      "o-memory-settings": HTMLAttributes<HTMLElement>;
      "o-memory-memories": HTMLAttributes<HTMLElement>;
      "o-modal-actions": HTMLAttributes<HTMLElement>;
      "o-templates-explore": HTMLAttributes<HTMLElement> & {
        "prop:onSelect"?: (
          entry: import("../pages/agents-home/templates-catalog-client.ts").TemplateCatalogEntry,
        ) => void;
      };
      "o-templates-catalog-dialog": HTMLAttributes<HTMLElement>;
      "o-github-identity": HTMLAttributes<HTMLElement>;
      "o-chat-permission-card": HTMLAttributes<HTMLElement>;
      "o-chat-run-failure-notice": HTMLAttributes<HTMLElement>;
      "o-chat-retry-status": HTMLAttributes<HTMLElement>;
      "o-session-diff-menu": HTMLAttributes<HTMLElement>;
      "o-mcp-servers-card": HTMLAttributes<HTMLElement>;
      "o-mcp-app-catalog": HTMLAttributes<HTMLElement> & { surface?: string };
      "o-update-run-view": HTMLAttributes<HTMLElement>;
      "o-plugins-page": HTMLAttributes<HTMLElement>;
      "o-dashboards-page": HTMLAttributes<HTMLElement>;
      "o-lobster-pet": HTMLAttributes<HTMLElement> & ElementProperties<LobsterPetProps>;
      "o-select-picker": HTMLAttributes<HTMLElementTagNameMap["o-select-picker"]> & {
        "prop:params": unknown;
      };
      "o-plugin-view": HTMLAttributes<HTMLElement> &
        PluginViewProperties & {
          "prop:defaultView": unknown;
          "prop:replacementCompanion"?: unknown;
          "prop:presented": boolean;
        };
      "o-message-reaction-picker": HTMLAttributes<HTMLElement>;
      "o-chat-aurohub-card": HTMLAttributes<HTMLElement> & {
        "prop:recommendation"?: AuroHubRecommendation;
        "prop:agentId"?: string;
      };
      "resizable-divider": Omit<HTMLAttributes<HTMLElement>, "onResize"> & {
        "prop:orientation"?: "horizontal" | "vertical";
        "prop:label": string;
        "prop:splitRatio": number;
        "prop:minRatio": number;
        "prop:maxRatio": number;
        "prop:measureRatio"?: () => number;
        "prop:measureSize"?: () => number;
        onResize: (event: CustomEvent<{ splitRatio: number }>) => void;
        "onResize-end"?: () => void;
      };
      "o-tooltip": HTMLAttributes<Tooltip> & {
        "prop:content"?: Tooltip["content"];
        "prop:describe"?: Tooltip["describe"];
        "prop:descriptionTarget"?: Tooltip["descriptionTarget"];
        "prop:pointerThrough"?: Tooltip["pointerThrough"];
        "prop:openOnClick"?: Tooltip["openOnClick"];
        "prop:disabled"?: Tooltip["disabled"];
        "prop:anchor"?: Tooltip["anchor"];
        "prop:placement"?: Tooltip["placement"];
        "prop:closeDelay"?: Tooltip["closeDelay"];
        "prop:hoverDismissDelay"?: Tooltip["hoverDismissDelay"];
        "prop:delay"?: Tooltip["delay"];
        "prop:autoSize"?: Tooltip["autoSize"];
        content?: string;
        disabled?: boolean;
        placement?: Tooltip["placement"];
        "open-on-click"?: boolean;
        "auto-size"?: boolean;
      };
      "o-viewer-facepile": HTMLAttributes<
        HTMLElementTagNameMap["o-viewer-facepile"]
      > &
        ElementProperties<
          Pick<
            HTMLElementTagNameMap["o-viewer-facepile"],
            | "staticParticipants"
            | "staticUsers"
            | "presencePayload"
            | "selfUser"
            | "selfInstanceId"
            | "sessionKey"
            | "excludeIdentities"
            | "totalCount"
            | "maxVisible"
            | "overflowInSlots"
            | "personActivity"
          >
        > & { variant?: "session" };
      "o-viewer-avatar": HTMLAttributes<HTMLElementTagNameMap["o-viewer-avatar"]> &
        ElementProperties<
          Pick<
            HTMLElementTagNameMap["o-viewer-avatar"],
            "identity" | "user" | "markAsViewer"
          >
        > & { variant?: HTMLElementTagNameMap["o-viewer-avatar"]["variant"] };
      "o-link-reader-hovercard-provider": HTMLAttributes<
        HTMLElementTagNameMap["o-link-reader-hovercard-provider"]
      > &
        ElementProperties<
          Pick<
            HTMLElementTagNameMap["o-link-reader-hovercard-provider"],
            | "client"
            | "readers"
            | "agentId"
            | "sessionKey"
            | "previewSeeds"
            | "pagePreviewContext"
            | "claimedReaders"
          >
        >;
      "o-chat-pdf-preview": HTMLAttributes<HTMLElement>;
      "o-chat-skill-learned-notice": HTMLAttributes<HTMLElement>;
      "o-agent-row-chip": HTMLAttributes<HTMLElement> & {
        "prop:agentId"?: string;
      };
      "o-systems-page": HTMLAttributes<HTMLElement>;
      "o-systems-sidebar": HTMLAttributes<
        HTMLElementTagNameMap["o-systems-sidebar"]
      > &
        ElementProperties<Pick<HTMLElementTagNameMap["o-systems-sidebar"], "controller">>;
      "o-mascot": LegacyAttributes<HTMLElement> & {
        mood?: MascotMood;
        "prop:size"?: number;
      };
    }
    interface SVGAttributes<T> {
      "xml:space"?: "default" | "preserve";
    }
  }
}
