import {
  withArtifactPreservingStateReads,
  withOStateDatabaseReadSnapshot,
} from "./o-state-db-readonly.js";

export function withArtifactPreservingStateSnapshot<T>(
  signal: AbortSignal,
  operation: () => Promise<T>,
): Promise<T> {
  return withArtifactPreservingStateReads(() =>
    withOStateDatabaseReadSnapshot(operation, { lazy: true, signal, preferLiveOwner: true }),
  );
}
