import type { SessionManager } from "o/plugin-sdk/agent-sessions";
import { expectTypeOf } from "vitest";

expectTypeOf<SessionManager["persist"]>().toBeFunction();

expectTypeOf<typeof import("o/plugin-sdk/agent-sessions")>().not.toHaveProperty(
  "prepareSessionToolResult",
);
expectTypeOf<typeof import("o/plugin-sdk/agent-sessions")>().not.toHaveProperty(
  "setSessionToolResultPreparer",
);
