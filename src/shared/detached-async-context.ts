import { resolveGlobalSingleton } from "./global-singleton.js";

const asyncHooks =
  typeof process === "undefined" ? undefined : process.getBuiltinModule?.("node:async_hooks");
const detachedAsyncContext = asyncHooks
  ? resolveGlobalSingleton(
      Symbol.for("o.detachedAsyncContext"),
      () => new asyncHooks.AsyncResource("o.detached-async-context"),
    )
  : undefined;

export function runInDetachedAsyncContext<T>(run: () => T): T {
  return detachedAsyncContext ? detachedAsyncContext.runInAsyncScope(run) : run();
}
