export { normalizeNullableString as normalizeNonEmptyString } from "@o/normalization-core/string-coerce";
export { readNonBlankString } from "@o/normalization-core/string-coerce";

export function normalizeStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}
