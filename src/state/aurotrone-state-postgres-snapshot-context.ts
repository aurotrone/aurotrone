import { AsyncLocalStorage } from "node:async_hooks";
import { resolveGlobalSingleton } from "../shared/global-singleton.js";

export const postgresStateReadSnapshot = resolveGlobalSingleton(
  Symbol.for("o.postgresStateReadSnapshot"),
  () => new AsyncLocalStorage<{ path: string; snapshot: string }>(),
);
