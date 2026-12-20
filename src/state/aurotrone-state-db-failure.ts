import { resolveGlobalSingleton } from "../shared/global-singleton.js";

const failurePaths = resolveGlobalSingleton(
  Symbol.for("o.stateDatabaseFailurePaths"),
  () => new WeakMap<Error, string>(),
);

export function markOStateDatabaseFailure(error: Error, pathname: string): void {
  failurePaths.set(error, pathname);
}

export function readOStateDatabaseFailurePath(error: Error): string | undefined {
  return failurePaths.get(error);
}

export function findOStateDatabaseFailure(
  error: unknown,
  pathname: string,
): Error | undefined {
  const pending = [error];
  const seen = new Set<unknown>();
  for (const current of pending) {
    if (!(current instanceof Error) || seen.has(current)) {
      continue;
    }
    seen.add(current);
    if (failurePaths.get(current) === pathname) {
      return current;
    }
    pending.push(current.cause);
    if (current instanceof AggregateError) {
      pending.push(...current.errors);
    }
  }
  return undefined;
}
