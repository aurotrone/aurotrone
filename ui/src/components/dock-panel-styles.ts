import rules from "./dock-panel.css?inline";

export const nativeDockPanelCss = `:is(o-terminal-panel, o-browser-panel, o-desktop-panel, o-link-reader-panel) {
${rules
  .replace(/:host(?:\(([^)]+)\))?/gu, "&$1")
  .replace(/:is\(\.bp,\s*\.tp\)/gu, ":where(.bp, .tp)")}
}`;
