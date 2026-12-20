import type { AssistantMessage } from "o/plugin-sdk/llm";
import { expectTypeOf } from "vitest";

const delivery: NonNullable<AssistantMessage["oDelivery"]> = {
  textPhaseRequiresTerminal: true,
};
expectTypeOf(delivery.textPhaseRequiresTerminal).toEqualTypeOf<true | undefined>();
