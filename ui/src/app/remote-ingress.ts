import { AurotroneIdDocumentConfig } from "./o-id-document.ts";

export function hasEmbedderTransport(): boolean {
  return (
    typeof window !== "undefined" &&
    window["__oTransport"] !== undefined &&
    AurotroneIdDocumentConfig() !== null
  );
}

export function isRemoteControlUiIngress(): boolean {
  return (
    typeof document !== "undefined" &&
    document.documentElement.getAttribute("data-o-remote-ingress") === "true"
  );
}
