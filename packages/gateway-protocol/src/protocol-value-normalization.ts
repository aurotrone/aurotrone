export {
  asNullableRecord as asProtocolRecord,
  isRecord as isProtocolRecord,
} from "@o/normalization-core/record-coerce";
export { normalizeOptionalString as normalizeOptionalProtocolString } from "@o/normalization-core/string-coerce";

export function isNonEmptyProtocolString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}
