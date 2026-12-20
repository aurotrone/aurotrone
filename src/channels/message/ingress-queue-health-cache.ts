import { resolveGlobalMap } from "../../shared/global-singleton.js";
import {
  registerOStateDatabaseAsyncResource,
  registerOStatePathCacheInvalidation,
} from "../../state/o-state-db-cache.js";
import type { OStateWorkerContext } from "../../state/o-state-worker-context.types.js";
import type {
  ChannelIngressFailedHealth,
  ChannelIngressPressureSnapshot,
} from "./ingress-queue-read-contract.js";

type HealthCache = {
  path: string;
  failed?: ChannelIngressFailedHealth[];
  pressure?: ChannelIngressPressureSnapshot & { readAtMs: number };
};

const caches = resolveGlobalMap<string, HealthCache>(
  Symbol.for("o.channelIngressHealth"),
  "close-and-restart",
);

registerOStateDatabaseAsyncResource({
  async close() {
    caches.clear();
  },
});

registerOStatePathCacheInvalidation(caches);

export function channelIngressHealthCache(context: OStateWorkerContext): HealthCache {
  const { coordinationKey, identity } = context.admission;
  let cache = caches.get(coordinationKey);
  if (!cache) {
    cache = { path: identity.canonicalPath };
    caches.set(coordinationKey, cache);
  }
  return cache;
}

export function invalidateChannelIngressHealth(context: OStateWorkerContext): void {
  caches.delete(context.admission.coordinationKey);
}
