import "@solidjs/web";

declare module "@solidjs/web" {
  namespace JSX {
    interface IntrinsicElements {
      "o-modal-actions": HTMLAttributes<HTMLElement>;
      "workboard-inline-text": HTMLAttributes<HTMLElement>;
      "o-workboard-session-status": HTMLAttributes<HTMLElement>;
    }
  }
}
