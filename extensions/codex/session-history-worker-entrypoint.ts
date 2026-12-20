import { createPluginRuntimeProcessEntrypoint } from "o/plugin-sdk/process-runtime";

export const codexHistoryWorkerEntrypoint = createPluginRuntimeProcessEntrypoint(
  "codexSessionHistory",
  import.meta.url,
);
