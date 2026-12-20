import rules from "./panel-tab-strip.css?inline";

const animation = `@keyframes tabstrip-pulse {
  50% {
    opacity: 0.35;
  }
}`;

export const nativePanelTabStripCss = `:is(o-terminal-panel, o-browser-panel, o-desktop-panel, o-link-reader-panel) {
${rules}
}\n${animation}`;
