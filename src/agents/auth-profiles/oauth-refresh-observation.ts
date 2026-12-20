import { retainCurrentWorkerNativeSection } from "@o/worker-runtime/worker";

export function beginOAuthRefreshObservation() {
  return { finish: retainCurrentWorkerNativeSection() };
}
