import "@solidjs/web";

declare module "@solidjs/web" {
  namespace JSX {
    interface IntrinsicElements {
      "o-plugin-manager": HTMLAttributes<HTMLElement>;
      "o-plugin-catalog-skeleton": HTMLAttributes<HTMLElement>;
      "o-plugin-settings-editor": HTMLAttributes<HTMLElement>;
      "o-plugin-credential-editor": HTMLAttributes<HTMLElement>;
    }
  }
}
