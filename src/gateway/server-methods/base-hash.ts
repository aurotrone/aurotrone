import { normalizeNullableString } from "@o/normalization-core/string-coerce";

export function resolveBaseHashParam(params: unknown): string | null {
  return normalizeNullableString((params as { baseHash?: unknown })?.baseHash);
}
