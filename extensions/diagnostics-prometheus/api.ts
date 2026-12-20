export type {
  DiagnosticEventMetadata,
  DiagnosticEventPayload,
} from "o/plugin-sdk/diagnostic-runtime";
export { isInternalDiagnosticEventMetadata } from "o/plugin-sdk/diagnostic-runtime";
export {
  emptyPluginConfigSchema,
  type OPluginApi,
  type OPluginHttpRouteHandler,
  type OPluginService,
  type OPluginServiceContext,
} from "o/plugin-sdk/plugin-entry";
export { redactSensitiveText } from "o/plugin-sdk/logging-core";

type PluginMetricsListener = Parameters<
  NonNullable<
    NonNullable<
      import("o/plugin-sdk/plugin-entry").OPluginServiceContext["internalDiagnostics"]
    >["onPluginMetrics"]
  >
>[0];
export type PluginMetricFamily = Parameters<PluginMetricsListener["record"]>[0];
