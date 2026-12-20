import type { OStateWorkerContext } from "../../state/o-state-worker-context.types.js";
import type { ConversationRef, SessionBindingRecord } from "./session-binding.types.js";

export const nativeSessionBindingSelection = Symbol.for("o.sessionBinding.nativeSelection");

export const nativeSessionBindingListBySessions = Symbol.for(
  "o.sessionBinding.nativeListBySessions",
);

export const nativeSessionBindingInspection = Symbol.for(
  "o.sessionBinding.nativeInspection",
);

export type NativeSessionBindingReads = {
  [nativeSessionBindingSelection]?: (
    refs: readonly ConversationRef[],
  ) => Promise<ReadonlyArray<SessionBindingRecord | null>>;
  [nativeSessionBindingListBySessions]?: (
    targetSessionKeys: readonly string[],
    context: OStateWorkerContext,
  ) => Promise<SessionBindingRecord[][]>;
  [nativeSessionBindingInspection]?: {
    capture(ref: ConversationRef): ConversationRef | null;
    assertCurrent(): void;
  };
};

export const expectedCurrentSessionBinding = Symbol.for("o.sessionBinding.expectedCurrent");
export type CurrentSessionBindingExpectation = {
  [expectedCurrentSessionBinding]?: SessionBindingRecord | null;
};
