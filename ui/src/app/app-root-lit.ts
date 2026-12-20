import type { JSX as SolidJSX } from "@solidjs/web";
import { listen } from "../lib/reactive/listener.ts";
import { isNativeWebChromeHost } from "./native-web-chrome.ts";

type RootElementAttributes = SolidJSX.HTMLAttributes<HTMLElement> & {
  [key: `prop:${string}`]: unknown;
};
declare module "@solidjs/web" {
  namespace JSX {
    interface IntrinsicElements {
      "o-tooltip-provider": RootElementAttributes;
      "o-gateway-url-confirmation": RootElementAttributes;
      "o-browser-document": RootElementAttributes;
      "o-board-document": RootElementAttributes;
      "o-login-gate": RootElementAttributes;
      "o-approval-page": RootElementAttributes;
      "o-question-page": RootElementAttributes;
      "o-session-progress-hovercard-provider": RootElementAttributes;
    }
  }
}

export function createLegacyFocusEscape(close: () => void): (label: string) => HTMLElement | null {
  let button: HTMLButtonElement | undefined;
  return (label) => {
    if (isNativeWebChromeHost()) {
      return null;
    }
    if (!button) {
      button = document.createElement("button");
      button.className = "btn btn--ghost";
      button.type = "button";
      listen(button, "click", close);
    }
    button.textContent = label;
    return button;
  };
}
