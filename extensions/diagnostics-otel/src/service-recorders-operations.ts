import { ROOT_CONTEXT, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import {
  normalizeDiagnosticValue,
  normalizeDiagnosticLane,
} from "o/plugin-sdk/diagnostic-runtime";
import type { DiagnosticEventPayload } from "o/plugin-sdk/diagnostic-runtime";
import { redactSensitiveText } from "o/plugin-sdk/security-runtime";
import { assignOptionalNumberAttrs } from "./service-attributes.js";
import {
  assignOtelContentAttr,
  normalizeOtelErrorMessage,
} from "./service-content-normalization.js";
import { CONTROL_UI_TELEMETRY_EXPORT_METHOD } from "./service-control-ui-relay.js";
import type { DiagnosticHandlers } from "./service-events.js";
import type { DiagnosticsRecorderRuntime } from "./service-recorder-runtime.js";
import type { RpcDispatchSpans } from "./service-rpc-dispatch-spans.js";
import type { SessionRecoveryDiagnosticEvent } from "./service-types.js";

// Fixed floor so trivial SQLite worker round trips do not each become a span.
const SQLITE_WORKER_REQUEST_SPAN_MIN_MS = 1;

export function createOperationsRecorders(
  runtime: DiagnosticsRecorderRuntime,
  dispatchSpans: RpcDispatchSpans,
) {
  const rowSelections = runtime.sessionRowSelectionBaseline;
  const sessionRecoveryAttrs = (evt: SessionRecoveryDiagnosticEvent) => {
    const attrs: Record<string, string> = { "o.state": evt.state };
    if (evt.reason) {
      attrs["o.reason"] = redactSensitiveText(evt.reason);
    }
    if (evt.activeWorkKind) {
      attrs["o.active_work_kind"] = evt.activeWorkKind;
    }
    return attrs;
  };

  const recordMemoryUsageMetrics = (
    evt: Extract<
      DiagnosticEventPayload,
      { type: "diagnostic.memory.sample" | "diagnostic.memory.pressure" }
    >,
    attrs: Record<string, string> = {},
  ) => {
    runtime.memoryRssHistogram.record(evt.memory.rssBytes, attrs);
    runtime.memoryHeapUsedHistogram.record(evt.memory.heapUsedBytes, attrs);
    runtime.memoryHeapTotalHistogram.record(evt.memory.heapTotalBytes, attrs);
    runtime.memoryExternalHistogram.record(evt.memory.externalBytes, attrs);
    runtime.memoryArrayBuffersHistogram.record(evt.memory.arrayBuffersBytes, attrs);
  };

  return {
    "sessions.list.baseline.retired"(evt, metadata) {
      if (metadata.trusted) {
        runtime.sessionsListBaselineRetirementsCounter.add(1, { cause: evt.cause });
      }
    },
    "gateway.ws.event"(evt, metadata) {
      if (!metadata.trusted) {
        return;
      }
      const attrs = { "o.gateway.ws.event": evt.event };
      runtime.gatewayWsEventsCounter.add(evt.count, attrs);
      runtime.gatewayWsEventBytesCounter.add(evt.bytes, attrs);
      if (evt.wireBytes !== undefined) {
        runtime.gatewayWsEventWireBytesCounter.add(evt.wireBytes, attrs);
      }
      for (const [le, count] of Object.entries(evt.frameBytes ?? {})) {
        runtime.gatewayWsEventFrameBytesCounter.add(count, { ...attrs, le });
      }
      if (evt.presenceMode) {
        const presenceAttrs = { "o.gateway.ws.mode": evt.presenceMode };
        runtime.gatewayWsPresenceFramesCounter.add(evt.count, presenceAttrs);
        runtime.gatewayWsPresenceBytesCounter.add(evt.bytes, presenceAttrs);
      }
      if (evt.sessionEvent) {
        const sessionAttrs = {
          ...attrs,
          "o.gateway.ws.reason": evt.sessionEvent.reason,
          "o.gateway.ws.delivery": evt.sessionEvent.delivery,
        };
        runtime.gatewayWsSessionEventFramesCounter.add(evt.count, sessionAttrs);
        runtime.gatewayWsSessionEventBytesCounter.add(evt.bytes, sessionAttrs);
      }
    },
    "gateway.ws.connections"(evt, metadata) {
      if (metadata.trusted) {
        runtime.gatewayWsOperatorConnectionsGauge.record(evt.operators);
      }
    },
    "sessions.list.retention"(evt, metadata) {
      if (metadata.trusted) {
        runtime.sessionsListRetainedViewsGauge.record(evt.views);
        runtime.sessionsListRetainedRefsGauge.record(evt.refs);
        runtime.sessionsListRetainedBytesGauge.record(evt.estimatedBytes);
      }
    },
    "sessions.projection.retention"(evt, metadata) {
      if (metadata.trusted) {
        runtime.sessionProjectionOwnersGauge.record(evt.projections);
        runtime.sessionProjectionRowsRetainedEntriesGauge.record(evt.entries);
        runtime.sessionProjectionRowsRetainedBytesGauge.record(evt.estimatedBytes);
        runtime.sessionProjectionRowsEstimateTruncatedGauge.record(evt.truncatedProjections);
      }
    },
    "sessions.event.retention"(evt, metadata) {
      if (metadata.trusted) {
        runtime.sessionEventRowsRetainedEntriesGauge.record(evt.entries);
        runtime.sessionEventRowsRetainedBytesGauge.record(evt.estimatedBytes);
      }
    },
    "sessions.event.rows.reset"(evt, metadata) {
      if (metadata.trusted) {
        runtime.sessionEventRowsResetCounter.add(evt.count, { cause: evt.cause });
      }
    },
    "worker.request"(evt, metadata) {
      if (
        !runtime.tracesEnabled ||
        !metadata.trusted ||
        evt.phase !== "completed" ||
        (evt.kind !== "sqlite_read" && evt.kind !== "sqlite_writer") ||
        evt.durationMs === undefined ||
        evt.durationMs < SQLITE_WORKER_REQUEST_SPAN_MIN_MS
      ) {
        return;
      }
      const traceContext = runtime.internalOrTrustedTraceContext(evt, metadata);
      const parentContext =
        dispatchSpans.liveContext(traceContext) ??
        runtime.exportedInternalOrTrustedContext(evt, metadata) ??
        dispatchSpans.parentContext(traceContext) ??
        runtime.internalOrTrustedExplicitParentContext(evt, metadata);
      if (!parentContext) {
        return;
      }
      const attrs: Record<string, string | number> = {
        "db.system.name": "sqlite",
        "o.sqlite.kind": evt.kind === "sqlite_writer" ? "writer" : "read",
        "o.sqlite.request_class": evt.requestClass,
      };
      const timing = evt.timing;
      if (timing) {
        const between = (start?: number, end?: number) =>
          start === undefined || end === undefined
            ? undefined
            : Math.round(Math.max(0, end - start) * 10) / 10;
        assignOptionalNumberAttrs(attrs, "o.sqlite.", {
          queue_wait_ms: between(timing.enqueued, timing.dispatched),
          delivery_ms: between(timing.posted, timing.received),
          admission_wait_ms: timing.admissionWaitMs,
          lock_wait_ms: timing.lockWaitMs,
          execute_ms: between(timing.executeStarted, timing.executeFinished),
          commit_ms: timing.commitMs,
          native_commit_ms: timing.nativeCommitMs,
          wal_checkpoint_ms: timing.walCheckpointMs,
          wal_checkpoint_overlap_ms: timing.walCheckpointOverlapMs,
        });
      }
      if (evt.lockHolderOperation) {
        attrs["o.sqlite.lock_holder_operation"] = normalizeDiagnosticValue(
          evt.lockHolderOperation,
        );
      }
      runtime
        .spanWithDuration("o.sqlite.request", attrs, evt.durationMs, {
          endTimeMs: evt.ts,
          parentContext,
          kind: SpanKind.CLIENT,
        })
        .end(evt.ts);
    },
    "gateway.rpc"(evt, metadata) {
      if (!metadata.trusted || (evt.phase === "response" && evt.firstResponse === false)) {
        return;
      }
      const attrs = { "o.gateway.rpc.method": evt.method };
      // Relayed browser telemetry keeps its metrics but adds no Gateway spans for exported batches.
      const traced = runtime.tracesEnabled && evt.method !== CONTROL_UI_TELEMETRY_EXPORT_METHOD;
      if (evt.phase === "received") {
        runtime.gatewayRpcRequestsCounter.add(1, attrs);
        const traceContext = runtime.internalOrTrustedTraceContext(evt, metadata);
        if (traced && traceContext?.spanId && !dispatchSpans.has(traceContext)) {
          dispatchSpans.start(
            traceContext,
            runtime.spanWithDuration("o.gateway.rpc.dispatch", attrs, undefined, {
              startTimeMs: evt.ts,
              parentContext:
                runtime.internalOrTrustedExplicitParentContext(evt, metadata) ?? ROOT_CONTEXT,
            }),
            evt.ts,
          );
        }
        return;
      }
      const outcomeAttrs = {
        "o.gateway.rpc.phase": evt.phase,
        "o.gateway.rpc.outcome": evt.outcome,
      };
      runtime.gatewayRpcOutcomesCounter.add(1, outcomeAttrs);
      switch (evt.phase) {
        case "response":
          if (evt.outcome === "ok" && evt.sessionsList?.baseMissReason) {
            runtime.sessionsListBaseMissesCounter.add(1, {
              reason: evt.sessionsList.baseMissReason,
            });
          }
          if (evt.outcome === "ok" || evt.outcome === "error") {
            runtime.gatewayRpcFirstResponseHistogram.record(evt.durationMs, attrs);
          }
          break;
        case "handler":
          runtime.gatewayRpcHandlerHistogram.record(evt.durationMs, attrs);
          runtime.gatewayRpcAdmissionHistogram.record(evt.admissionMs, attrs);
          break;
        case "dispatch":
          if (evt.queueWaitMs !== undefined) {
            runtime.gatewayRpcQueueWaitHistogram.record(evt.queueWaitMs, attrs);
          }
          break;
      }
      if (!traced) {
        return;
      }
      const spanAttrs = {
        ...attrs,
        ...outcomeAttrs,
        ...(evt.phase === "handler"
          ? { "o.gateway.rpc.admission_ms": evt.admissionMs }
          : {}),
        ...(evt.phase === "dispatch" ? { "o.gateway.rpc.response": evt.response } : {}),
      };
      const liveDispatch =
        evt.phase === "dispatch"
          ? dispatchSpans.take(runtime.internalOrTrustedTraceContext(evt, metadata))
          : undefined;
      if (liveDispatch) {
        runtime.setSpanAttrs(liveDispatch.span, spanAttrs);
      }
      const span =
        liveDispatch?.span ??
        runtime.spanWithDuration(`o.gateway.rpc.${evt.phase}`, spanAttrs, evt.durationMs, {
          endTimeMs: evt.ts,
          parentContext:
            runtime.internalOrTrustedExplicitParentContext(evt, metadata) ?? ROOT_CONTEXT,
        });
      if (evt.outcome === "error" || evt.outcome === "threw") {
        span.setStatus({ code: SpanStatusCode.ERROR });
      }
      span.end(liveDispatch ? liveDispatch.startedAt + evt.durationMs : evt.ts);
    },
    "queue.lane.enqueue"(evt) {
      const attrs = { "o.lane": normalizeDiagnosticLane(evt.lane) };
      runtime.laneEnqueueCounter.add(1, attrs);
      runtime.queueDepthHistogram.record(evt.queueSize, attrs);
    },
    "queue.lane.dequeue"(evt) {
      const attrs = { "o.lane": normalizeDiagnosticLane(evt.lane) };
      runtime.laneDequeueCounter.add(1, attrs);
      runtime.queueDepthHistogram.record(evt.queueSize, attrs);
      if (typeof evt.waitMs === "number") {
        runtime.queueWaitHistogram.record(evt.waitMs, attrs);
      }
    },
    "session.state"(evt) {
      const attrs: Record<string, string> = { "o.state": evt.state };
      if (evt.reason) {
        attrs["o.reason"] = redactSensitiveText(evt.reason);
      }
      runtime.sessionStateCounter.add(1, attrs);
    },
    "session.turn.created"(evt) {
      runtime.sessionTurnCreatedCounter.add(1, {
        "o.agent": normalizeDiagnosticValue(evt.agentId, "unknown"),
        "o.channel": normalizeDiagnosticValue(evt.channel, "unknown"),
        "o.trigger": evt.trigger,
      });
    },
    "session.stuck"(evt) {
      const attrs: Record<string, string> = { "o.state": evt.state };
      runtime.sessionStuckCounter.add(1, attrs);
      if (typeof evt.ageMs === "number") {
        runtime.sessionStuckAgeHistogram.record(evt.ageMs, attrs);
      }
      if (!runtime.tracesEnabled) {
        return;
      }
      const spanAttrs: Record<string, string | number> = { ...attrs };
      spanAttrs["o.queueDepth"] = evt.queueDepth ?? 0;
      spanAttrs["o.ageMs"] = evt.ageMs;
      const span = runtime.tracer.startSpan("o.session.stuck", { attributes: spanAttrs });
      span.setStatus({ code: SpanStatusCode.ERROR, message: "session stuck" });
      span.end();
    },
    "session.recovery.requested"(evt) {
      const attrs = sessionRecoveryAttrs(evt);
      attrs["o.action"] = evt.allowActiveAbort ? "abort" : "recover";
      runtime.sessionRecoveryRequestedCounter.add(1, attrs);
      runtime.sessionRecoveryAgeHistogram.record(evt.ageMs, attrs);
    },
    "session.recovery.completed"(evt) {
      const attrs = sessionRecoveryAttrs(evt);
      attrs["o.status"] = evt.status;
      attrs["o.action"] = normalizeDiagnosticValue(evt.action, "unknown");
      if (evt.outcomeReason) {
        attrs["o.reason"] = redactSensitiveText(evt.outcomeReason);
      }
      runtime.sessionRecoveryCompletedCounter.add(1, attrs);
      runtime.sessionRecoveryAgeHistogram.record(evt.ageMs, attrs);
    },
    "talk.event"(evt, metadata) {
      if (!metadata.trusted) {
        return;
      }
      const attrs = {
        "o.talk.brain": normalizeDiagnosticValue(evt.brain),
        "o.talk.event_type": normalizeDiagnosticValue(evt.talkEventType),
        "o.talk.mode": normalizeDiagnosticValue(evt.mode),
        "o.talk.provider": normalizeDiagnosticValue(evt.provider),
        "o.talk.transport": normalizeDiagnosticValue(evt.transport),
      };
      runtime.talkEventCounter.add(1, attrs);
      if (typeof evt.durationMs === "number") {
        runtime.talkEventDurationHistogram.record(evt.durationMs, attrs);
      }
      if (typeof evt.byteLength === "number") {
        runtime.talkAudioBytesHistogram.record(evt.byteLength, attrs);
      }
    },
    "run.attempt"(evt) {
      runtime.runAttemptCounter.add(1, { "o.attempt": evt.attempt });
    },
    "tool.loop"(evt) {
      const attrs = {
        "o.toolName": normalizeDiagnosticValue(evt.toolName, "tool"),
        "o.loop.level": evt.level,
        "o.loop.action": evt.action,
        "o.loop.detector": evt.detector,
        "o.loop.count": evt.count,
        ...(evt.pairedToolName
          ? { "o.loop.paired_tool": normalizeDiagnosticValue(evt.pairedToolName, "tool") }
          : {}),
      };
      runtime.toolLoopCounter.add(1, attrs);
      if (!runtime.tracesEnabled) {
        return;
      }
      const spanAttrs: Record<string, string | number | boolean> = { ...attrs };
      runtime.addRunAttrs(spanAttrs, evt);
      const span = runtime.spanWithDuration("o.tool.loop", spanAttrs, 0, {
        endTimeMs: evt.ts,
      });
      if (evt.level === "critical" || evt.action === "block") {
        span.setStatus({
          code: SpanStatusCode.ERROR,
          message: `${evt.detector}:${evt.action}`,
        });
      }
      span.end(evt.ts);
    },
    "diagnostic.memory.sample": (evt, metadata) => {
      recordMemoryUsageMetrics(evt);
      const totals = metadata.trusted && evt.memory.sessionRowSelections;
      if (!totals) {
        return;
      }
      for (const selection of totals.selections) {
        const key = `${selection.kind}:${selection.task}`;
        const previous = rowSelections.selections.get(key);
        const attrs = { kind: selection.kind, task: selection.task };
        runtime.sessionRowSelectionsCounter.add(selection.calls - (previous?.calls ?? 0), attrs);
        runtime.sessionRowSelectionRowsCounter.add(selection.rows - (previous?.rows ?? 0), attrs);
        rowSelections.selections.set(key, selection);
      }
      runtime.sessionRowSelectionResetsCounter.add(totals.resets - rowSelections.resets);
      rowSelections.resets = totals.resets;
    },
    "diagnostic.memory.pressure"(evt) {
      const attrs = {
        "o.memory.level": evt.level,
        "o.memory.reason": evt.reason,
      };
      runtime.memoryPressureCounter.add(1, attrs);
      recordMemoryUsageMetrics(evt, attrs);
      if (!runtime.tracesEnabled) {
        return;
      }
      const spanAttrs: Record<string, string | number | boolean> = {
        ...attrs,
        "o.memory.rss_bytes": evt.memory.rssBytes,
        "o.memory.heap_used_bytes": evt.memory.heapUsedBytes,
        "o.memory.heap_total_bytes": evt.memory.heapTotalBytes,
        "o.memory.external_bytes": evt.memory.externalBytes,
        "o.memory.array_buffers_bytes": evt.memory.arrayBuffersBytes,
      };
      assignOptionalNumberAttrs(spanAttrs, "o.memory.", {
        threshold_bytes: evt.thresholdBytes,
        rss_growth_bytes: evt.rssGrowthBytes,
        window_ms: evt.windowMs,
      });
      const span = runtime.spanWithDuration("o.memory.pressure", spanAttrs, 0, {
        endTimeMs: evt.ts,
      });
      if (evt.level === "critical") {
        span.setStatus({
          code: SpanStatusCode.ERROR,
          message: evt.reason,
        });
      }
      span.end(evt.ts);
    },
    "diagnostic.async_queue.dropped"(evt) {
      runtime.asyncQueueDroppedCounter.add(evt.droppedEvents, {
        "o.diagnostic.async_queue.drop_class": "total",
      });
      for (const [dropClass, field] of [
        ["trusted", "droppedTrustedEvents"],
        ["untrusted", "droppedUntrustedEvents"],
        ["priority", "droppedPriorityEvents"],
      ] as const) {
        if (evt[field] !== undefined) {
          runtime.asyncQueueDroppedCounter.add(evt[field], {
            "o.diagnostic.async_queue.drop_class": dropClass,
          });
        }
      }
    },
    "run.completed"(evt, metadata, privateData) {
      const attrs: Record<string, string | number> = {
        "o.outcome": evt.outcome,
        "o.provider": evt.provider ?? "unknown",
        "o.model": evt.model ?? "unknown",
      };
      if (evt.channel) {
        attrs["o.channel"] = evt.channel;
      }
      if (evt.blockedBy) {
        attrs["o.blocked_by"] = normalizeDiagnosticValue(evt.blockedBy, "unknown");
      }
      runtime.durationHistogram.record(evt.durationMs, attrs);
      if (!runtime.tracesEnabled) {
        return;
      }
      const spanAttrs: Record<string, string | number | boolean> = {
        "o.outcome": evt.outcome,
      };
      runtime.addRunAttrs(spanAttrs, evt);
      if (evt.blockedBy) {
        spanAttrs["o.blocked_by"] = normalizeDiagnosticValue(evt.blockedBy, "unknown");
      }
      if (evt.errorCategory) {
        spanAttrs["o.errorCategory"] = normalizeDiagnosticValue(evt.errorCategory, "other");
      }
      const redactedError = normalizeOtelErrorMessage(privateData.errorMessage);
      if (redactedError) {
        spanAttrs["o.error"] = redactedError;
      }
      if (runtime.captureContent) {
        assignOtelContentAttr(spanAttrs, "input.value", privateData.messageContent?.userPrompt);
        assignOtelContentAttr(spanAttrs, "output.value", privateData.messageContent?.finalResponse);
      }
      const trustedTrace = runtime.trustedTraceContext(evt, metadata);
      const trackedSpan = trustedTrace?.spanId
        ? runtime.activeTrustedSpans.get(trustedTrace.spanId)
        : undefined;
      const span =
        trackedSpan ??
        runtime.spanWithDuration("o.run", spanAttrs, evt.durationMs, {
          parentContext: runtime.activeTrustedParentContext(evt, metadata),
          endTimeMs: evt.ts,
        });
      runtime.setSpanAttrs(span, spanAttrs);
      if (evt.outcome === "error") {
        const message =
          redactedError ?? (evt.errorCategory ? redactSensitiveText(evt.errorCategory) : undefined);
        span.setStatus({
          code: SpanStatusCode.ERROR,
          ...(message ? { message } : {}),
        });
      }
      runtime.completeTrackedLifecycleSpan(trackedSpan ? trustedTrace : undefined, span, evt.ts);
    },
  } satisfies DiagnosticHandlers;
}
