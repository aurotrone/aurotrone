import { normalizeOptionalStringifiedId } from "@o/normalization-core/string-coerce";

export function normalizeOutboundThreadId(value?: string | number | null): string | undefined {
  return normalizeOptionalStringifiedId(value);
}
