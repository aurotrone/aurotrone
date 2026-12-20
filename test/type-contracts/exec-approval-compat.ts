import type { GatewayRequestHandlerOptions } from "o/plugin-sdk/gateway-runtime";
import { expectTypeOf } from "vitest";

expectTypeOf<
  NonNullable<GatewayRequestHandlerOptions["sessionMutationCommitGuard"]>
>().toEqualTypeOf<() => void>();
