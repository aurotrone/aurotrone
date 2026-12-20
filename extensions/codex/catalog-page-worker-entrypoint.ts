import { createPluginRuntimeProcessEntrypoint } from "o/plugin-sdk/process-runtime";

export const codexCatalogPageWorkerEntrypoint = createPluginRuntimeProcessEntrypoint(
  "codexCatalogPage",
  import.meta.url,
);
