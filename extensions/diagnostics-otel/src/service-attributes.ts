import type { LogRecord } from "@opentelemetry/api-logs";
import { normalizeDiagnosticValue } from "o/plugin-sdk/diagnostic-runtime";
import type {
  DiagnosticEventPayload,
  DiagnosticTraceContext,
} from "o/plugin-sdk/diagnostic-runtime";
import { redactSensitiveText } from "o/plugin-sdk/security-runtime";
import { SECURITY_TARGET_NAME_VALUE_RE } from "./service-constants.js";
import { normalizeOtelLogString } from "./service-content-normalization.js";
import type { SecuritySeverityText } from "./service-types.js";

const DROPPED_OTEL_ATTRIBUTE_KEYS = new Set([
  "o.callId",
  "o.call_id",
  "o.chatId",
  "o.chat_id",
  "o.messageId",
  "o.message_id",
  "o.parentSpanId",
  "o.parent_span_id",
  "o.runId",
  "o.run_id",
  "o.sessionId",
  "o.session_id",
  "o.sessionKey",
  "o.session_key",
  "o.spanId",
  "o.span_id",
  "o.toolCallId",
  "o.tool_call_id",
  "o.traceId",
  "o.trace_id",
]);
const IDENTITY_DETAIL_KEYS = new Set(
  [...DROPPED_OTEL_ATTRIBUTE_KEYS].map((key) => key.slice("o.".length)),
);
const MAX_OTEL_LOG_ATTRIBUTE_COUNT = 64;
const MAX_OTEL_LOG_ATTRIBUTE_VALUE_CHARS = 4 * 1024;
const OTEL_LOG_RAW_ATTRIBUTE_KEY_RE = /^[A-Za-z0-9_.:-]{1,64}$/u;
const OTEL_LOG_ATTRIBUTE_KEY_RE = /^[A-Za-z0-9_.:-]{1,96}$/u;
const BLOCKED_OTEL_LOG_ATTRIBUTE_KEYS = new Set(["__proto__", "prototype", "constructor"]);

export function assignOptionalNumberAttrs(
  attributes: Record<string, string | number | boolean>,
  prefix: string,
  values: Record<string, number | undefined>,
): void {
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) {
      attributes[`${prefix}${key}`] = value;
    }
  }
}

export function isOtelIdentityDetailKey(key: string): boolean {
  return IDENTITY_DETAIL_KEYS.has(key);
}

export function redactOtelAttributes(attributes: Record<string, string | number | boolean>) {
  const redactedAttributes: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(attributes)) {
    if (DROPPED_OTEL_ATTRIBUTE_KEYS.has(key)) {
      continue;
    }
    redactedAttributes[key] = typeof value === "string" ? redactSensitiveText(value) : value;
  }
  return redactedAttributes;
}

function securityTargetNameAttr(value: string): string {
  const redacted = redactSensitiveText(value.trim());
  const redactedLower = redacted.toLowerCase();
  if (redactedLower.startsWith("agent:") || redactedLower.includes(":agent:")) {
    return "unknown";
  }
  return SECURITY_TARGET_NAME_VALUE_RE.test(redacted) ? redacted : "unknown";
}

function otelLogTimestampIso(timestamp: LogRecord["timestamp"]): string {
  if (timestamp instanceof Date) {
    return timestamp.toISOString();
  }
  if (typeof timestamp === "number" && Number.isFinite(timestamp)) {
    return new Date(timestamp).toISOString();
  }
  if (Array.isArray(timestamp)) {
    const [seconds, nanoseconds] = timestamp;
    if (Number.isFinite(seconds) && Number.isFinite(nanoseconds)) {
      return new Date(seconds * 1000 + Math.trunc(nanoseconds / 1_000_000)).toISOString();
    }
  }
  return new Date().toISOString();
}

export function writeStdoutDiagnosticLogRecord(params: {
  logRecord: LogRecord;
  serviceName: string;
  traceContext?: DiagnosticTraceContext;
}): void {
  const { logRecord, serviceName, traceContext } = params;
  const line = {
    ts: otelLogTimestampIso(logRecord.timestamp),
    signal: "o.diagnostic.log",
    "service.name": serviceName,
    severityText: logRecord.severityText,
    severityNumber: logRecord.severityNumber,
    body: logRecord.body,
    attributes: logRecord.attributes ?? {},
    ...(traceContext?.traceId ? { trace_id: traceContext.traceId } : {}),
    ...(traceContext?.spanId ? { span_id: traceContext.spanId } : {}),
    ...(traceContext?.traceFlags ? { trace_flags: traceContext.traceFlags } : {}),
  };
  process.stdout.write(`${JSON.stringify(line)}\n`);
}

export function assignOtelLogAttribute(
  attributes: Record<string, string | number | boolean>,
  key: string,
  value: string | number | boolean,
): void {
  if (Object.keys(attributes).length >= MAX_OTEL_LOG_ATTRIBUTE_COUNT) {
    return;
  }
  if (BLOCKED_OTEL_LOG_ATTRIBUTE_KEYS.has(key)) {
    return;
  }
  if (redactSensitiveText(key) !== key) {
    return;
  }
  if (!OTEL_LOG_ATTRIBUTE_KEY_RE.test(key)) {
    return;
  }
  if (typeof value === "string") {
    attributes[key] = normalizeOtelLogString(value, MAX_OTEL_LOG_ATTRIBUTE_VALUE_CHARS);
    return;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    attributes[key] = value;
    return;
  }
  if (typeof value === "boolean") {
    attributes[key] = value;
  }
}

function assignOtelEventAttributes(
  attributes: Record<string, string | number | boolean>,
  eventAttributes: Record<string, string | number | boolean> | undefined,
  keyPrefix: string,
  normalizeString?: (value: string) => string,
): void {
  if (!eventAttributes) {
    return;
  }
  for (const [rawKey, value] of Object.entries(eventAttributes)) {
    if (Object.keys(attributes).length >= MAX_OTEL_LOG_ATTRIBUTE_COUNT) {
      break;
    }
    const key = rawKey.trim();
    if (
      BLOCKED_OTEL_LOG_ATTRIBUTE_KEYS.has(key) ||
      redactSensitiveText(key) !== key ||
      !OTEL_LOG_RAW_ATTRIBUTE_KEY_RE.test(key)
    ) {
      continue;
    }
    const normalized =
      typeof value === "string" && normalizeString ? normalizeString(value) : value;
    assignOtelLogAttribute(attributes, `${keyPrefix}${key}`, normalized);
  }
}

export function assignOtelLogEventAttributes(
  attributes: Record<string, string | number | boolean>,
  eventAttributes: Record<string, string | number | boolean> | undefined,
): void {
  assignOtelEventAttributes(attributes, eventAttributes, "o.");
}

export function securitySeverityText(
  severity: Extract<DiagnosticEventPayload, { type: "security.event" }>["severity"],
): SecuritySeverityText {
  switch (severity) {
    case "critical":
      return "FATAL";
    case "high":
      return "ERROR";
    case "medium":
      return "WARN";
    case "info":
    case "low":
      return "INFO";
  }
  const unreachable: never = severity;
  return unreachable;
}

export function assignOtelSecurityAttributes(
  attributes: Record<string, string | number | boolean>,
  evt: Extract<DiagnosticEventPayload, { type: "security.event" }>,
): void {
  const assignOptionalNormalized = (key: string, value: string | undefined) => {
    if (value) {
      assignOtelLogAttribute(attributes, key, normalizeDiagnosticValue(value));
    }
  };
  assignOtelLogAttribute(attributes, "o.security.event_id", evt.eventId);
  assignOtelLogAttribute(attributes, "o.security.category", evt.category);
  assignOtelLogAttribute(
    attributes,
    "o.security.action",
    normalizeDiagnosticValue(evt.action),
  );
  assignOtelLogAttribute(attributes, "o.security.outcome", evt.outcome);
  assignOtelLogAttribute(attributes, "o.security.severity", evt.severity);
  assignOptionalNormalized("o.security.reason", evt.reason);
  if (evt.actor) {
    assignOtelLogAttribute(attributes, "o.security.actor.kind", evt.actor.kind);
    assignOptionalNormalized("o.security.actor.id_hash", evt.actor.idHash);
    assignOptionalNormalized("o.security.actor.device_id_hash", evt.actor.deviceIdHash);
    assignOptionalNormalized("o.security.actor.channel", evt.actor.channel);
    assignOptionalNormalized("o.security.actor.role", evt.actor.role);
    if (evt.actor.scopes?.length) {
      assignOtelLogAttribute(
        attributes,
        "o.security.actor.scopes",
        evt.actor.scopes.map((scope) => normalizeDiagnosticValue(scope)).join(","),
      );
    }
  }
  if (evt.target) {
    assignOtelLogAttribute(attributes, "o.security.target.kind", evt.target.kind);
    assignOptionalNormalized("o.security.target.id_hash", evt.target.idHash);
    if (evt.target.name) {
      assignOtelLogAttribute(
        attributes,
        "o.security.target.name",
        securityTargetNameAttr(evt.target.name),
      );
    }
    assignOptionalNormalized("o.security.target.owner", evt.target.owner);
  }
  if (evt.policy) {
    assignOptionalNormalized("o.security.policy.id", evt.policy.id);
    if (evt.policy.decision) {
      assignOtelLogAttribute(attributes, "o.security.policy.decision", evt.policy.decision);
    }
    assignOptionalNormalized("o.security.policy.reason", evt.policy.reason);
  }
  if (evt.control) {
    assignOptionalNormalized("o.security.control.id", evt.control.id);
    if (evt.control.family) {
      assignOtelLogAttribute(attributes, "o.security.control.family", evt.control.family);
    }
  }
  assignOtelEventAttributes(
    attributes,
    evt.attributes,
    "o.security.attribute.",
    normalizeDiagnosticValue,
  );
}
