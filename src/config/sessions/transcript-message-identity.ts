import { asOptionalRecord } from "@o/normalization-core/record-coerce";
import { normalizeNullableString } from "@o/normalization-core/string-coerce";

export function readMessageIdempotencyKey(message: unknown): string | null {
  return normalizeNullableString(asOptionalRecord(message)?.idempotencyKey);
}
