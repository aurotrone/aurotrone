import { SpanStatusCode } from "@opentelemetry/api";
import {
  normalizeDiagnosticValue,
  normalizeDiagnosticLane,
} from "o/plugin-sdk/diagnostic-runtime";
import type {
  DiagnosticEventMetadata,
  DiagnosticEventPayload,
  DiagnosticEventPrivateData,
} from "o/plugin-sdk/diagnostic-runtime";
import { redactOtelAttributes } from "./service-attributes.js";
import {
  assignOtelContentAttr,
  normalizeOtelErrorMessage,
} from "./service-content-normalization.js";
import type { DiagnosticHandlers } from "./service-events.js";
import { assignOtelModelContentAttributes } from "./service-genai-content.js";
import type { DiagnosticsRecorderRuntime } from "./service-recorder-runtime.js";
import type { HarnessRunDiagnosticEvent } from "./service-types.js";

export function createHarnessRecorders(runtime: DiagnosticsRecorderRuntime) {
  const harnessRunMetricAttrs = (evt: HarnessRunDiagnosticEvent) => ({
    "o.harness.id": normalizeDiagnosticValue(evt.harnessId, "unknown"),
    "o.harness.plugin": normalizeDiagnosticValue(evt.pluginId),
    ...(evt.type === "harness.run.started"
      ? {}
      : {
          "o.outcome": evt.type === "harness.run.error" ? "error" : evt.outcome,
        }),
    "o.provider": normalizeDiagnosticValue(evt.provider, "unknown"),
    "o.model": normalizeDiagnosticValue(evt.model, "unknown"),
    ...(evt.channel ? { "o.channel": normalizeDiagnosticValue(evt.channel) } : {}),
  });

  function recordHarnessRunFinished(
    evt: Extract<DiagnosticEventPayload, { type: "harness.run.completed" | "harness.run.error" }>,
    metadata: DiagnosticEventMetadata,
    privateData: DiagnosticEventPrivateData,
  ) {
    const errorType =
      evt.type === "harness.run.error"
        ? normalizeDiagnosticValue(evt.errorCategory, "other")
        : "error";
    const attrs = {
      ...harnessRunMetricAttrs(evt),
      ...(evt.type === "harness.run.error"
        ? { "o.harness.phase": evt.phase, "o.errorCategory": errorType }
        : {}),
    };
    runtime.harnessDurationHistogram.record(evt.durationMs, attrs);
    if (!runtime.tracesEnabled) {
      return;
    }
    const spanAttrs: Record<string, string | number | boolean> = { ...attrs };
    runtime.addRunAttrs(spanAttrs, evt);
    if (evt.type === "harness.run.completed") {
      if (evt.resultClassification) {
        spanAttrs["o.harness.result_classification"] = normalizeDiagnosticValue(
          evt.resultClassification,
        );
      }
      if (typeof evt.yieldDetected === "boolean") {
        spanAttrs["o.harness.yield_detected"] = evt.yieldDetected;
      }
      if (evt.itemLifecycle) {
        spanAttrs["o.harness.items.started"] = evt.itemLifecycle.startedCount;
        spanAttrs["o.harness.items.completed"] = evt.itemLifecycle.completedCount;
        spanAttrs["o.harness.items.active"] = evt.itemLifecycle.activeCount;
      }
    } else {
      spanAttrs["error.type"] = errorType;
      if (evt.cleanupFailed) {
        spanAttrs["o.harness.cleanup_failed"] = true;
      }
    }
    const redactedError = normalizeOtelErrorMessage(privateData.errorMessage);
    if (redactedError) {
      spanAttrs["o.error"] = redactedError;
    }
    if (runtime.captureContent) {
      assignOtelContentAttr(spanAttrs, "input.value", privateData.harnessContent?.userPrompt);
      assignOtelContentAttr(spanAttrs, "output.value", privateData.harnessContent?.finalResponse);
    }
    const trustedTrace = runtime.trustedTraceContext(evt, metadata);
    const trackedSpan = trustedTrace?.spanId
      ? runtime.activeTrustedSpans.get(trustedTrace.spanId)
      : undefined;
    const span =
      trackedSpan ??
      runtime.spanWithDuration("o.harness.run", spanAttrs, evt.durationMs, {
        parentContext: runtime.activeTrustedParentContext(evt, metadata),
        endTimeMs: evt.ts,
      });
    runtime.setSpanAttrs(span, spanAttrs);
    if (evt.type === "harness.run.error" || evt.outcome === "error") {
      span.setStatus({ code: SpanStatusCode.ERROR, message: redactedError ?? errorType });
    }
    runtime.completeTrackedLifecycleSpan(trackedSpan ? trustedTrace : undefined, span, evt.ts);
  }

  return {
    "agent.commentary"(evt, metadata, privateData) {
      if (!runtime.tracesEnabled || !metadata.trusted) {
        return;
      }
      const span = runtime.getTrackedInternalOrTrustedSpan(evt, metadata);
      if (!span) {
        return;
      }
      const attrs: Record<string, string | number | boolean> = {
        "o.harness.id": normalizeDiagnosticValue(evt.harnessId, "unknown"),
        "o.commentary.sequence": evt.sourceSequence,
        "o.commentary.text_length": evt.textLength,
        "o.commentary.content_truncated": evt.contentTruncated,
      };
      assignOtelModelContentAttributes(attrs, privateData.modelContent, runtime.captureContent);
      span.addEvent(
        "o.agent.commentary",
        redactOtelAttributes(attrs),
        evt.sourceTimestampMs,
      );
    },
    "harness.run.started"(evt, metadata, privateData) {
      if (!runtime.tracesEnabled || !metadata.trusted) {
        return;
      }
      const spanAttrs: Record<string, string | number | boolean> = {
        ...harnessRunMetricAttrs(evt),
      };
      runtime.addRunAttrs(spanAttrs, evt);
      if (runtime.captureContent) {
        assignOtelContentAttr(spanAttrs, "input.value", privateData.harnessContent?.userPrompt);
      }
      runtime.trackInternalOrTrustedSpan(
        evt,
        metadata,
        runtime.spanWithDuration("o.harness.run", spanAttrs, undefined, {
          parentContext: runtime.activeTrustedParentContext(evt, metadata),
          startTimeMs: evt.ts,
        }),
      );
    },
    "context.assembled"(evt, metadata) {
      if (!runtime.tracesEnabled) {
        return;
      }
      const spanAttrs: Record<string, string | number | boolean> = {
        "o.context.message_count": evt.messageCount,
        "o.context.history_text_chars": evt.historyTextChars,
        "o.context.history_image_blocks": evt.historyImageBlocks,
        "o.context.max_message_text_chars": evt.maxMessageTextChars,
        "o.context.system_prompt_chars": evt.systemPromptChars,
        "o.context.prompt_chars": evt.promptChars,
        "o.context.prompt_images": evt.promptImages,
      };
      runtime.addRunAttrs(spanAttrs, evt);
      if (evt.contextTokenBudget !== undefined) {
        spanAttrs["o.context.token_budget"] = evt.contextTokenBudget;
      }
      if (evt.reserveTokens !== undefined) {
        spanAttrs["o.context.reserve_tokens"] = evt.reserveTokens;
      }
      const span = runtime.spanWithDuration("o.context.assembled", spanAttrs, 0, {
        parentContext: runtime.activeTrustedParentContext(evt, metadata),
        endTimeMs: evt.ts,
      });
      span.end(evt.ts);
    },
    "model.failover"(evt, metadata) {
      const metricAttrs: Record<string, string> = {
        "o.failover.reason": normalizeDiagnosticValue(evt.reason, "unknown"),
        "o.failover.suspended":
          evt.suspended === undefined ? "unknown" : String(evt.suspended),
        "o.lane": normalizeDiagnosticLane(evt.lane, "unknown"),
        "o.model": normalizeDiagnosticValue(evt.fromModel),
        "o.provider": normalizeDiagnosticValue(evt.fromProvider),
        "o.failover.to_model": normalizeDiagnosticValue(evt.toModel),
        "o.failover.to_provider": normalizeDiagnosticValue(evt.toProvider),
      };
      runtime.modelFailoverCounter.add(1, metricAttrs);
      if (!runtime.tracesEnabled) {
        return;
      }
      const spanAttrs: Record<string, string | number | boolean> = {
        "o.failover.reason": normalizeDiagnosticValue(evt.reason, "unknown"),
      };
      if (evt.fromProvider) {
        spanAttrs["o.provider"] = evt.fromProvider;
      }
      if (evt.fromModel) {
        spanAttrs["o.model"] = evt.fromModel;
      }
      if (evt.toProvider) {
        spanAttrs["o.failover.to_provider"] = evt.toProvider;
      }
      if (evt.toModel) {
        spanAttrs["o.failover.to_model"] = evt.toModel;
      }
      if (evt.lane) {
        spanAttrs["o.lane"] = normalizeDiagnosticLane(evt.lane, "unknown");
      }
      if (evt.suspended !== undefined) {
        spanAttrs["o.failover.suspended"] = evt.suspended;
      }
      if (evt.cascadeDepth !== undefined) {
        spanAttrs["o.failover.cascade_depth"] = evt.cascadeDepth;
      }
      const span = runtime.spanWithDuration("o.model.failover", spanAttrs, 0, {
        parentContext: runtime.activeTrustedParentContext(evt, metadata),
        endTimeMs: evt.ts,
      });
      span.end(evt.ts);
    },
    "harness.run.completed": recordHarnessRunFinished,
    "harness.run.error": recordHarnessRunFinished,
  } satisfies DiagnosticHandlers;
}
