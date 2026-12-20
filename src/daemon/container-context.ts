import { normalizeOptionalString } from "@o/normalization-core/string-coerce";

export function resolveDaemonContainerContext(
  env: Record<string, string | undefined> = process.env,
): string | null {
  return (
    normalizeOptionalString(env.AUROTRONE_CONTAINER_HINT) ||
    normalizeOptionalString(env.AUROTRONE_CONTAINER) ||
    null
  );
}
