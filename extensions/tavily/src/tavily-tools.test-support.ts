import type { OConfig } from "o/plugin-sdk/config-contracts";
import type { OPluginToolContext } from "o/plugin-sdk/plugin-entry";
import type { OPluginApi } from "o/plugin-sdk/plugin-runtime";
import { createTestPluginApi } from "o/plugin-sdk/plugin-test-api";
import tavilyPlugin from "../index.js";

export function captureTavilyTools(config: OConfig = {}) {
  const registeredTools = new Map<string, Parameters<OPluginApi["registerTool"]>[0]>();
  tavilyPlugin.register(
    createTestPluginApi({
      config,
      registerTool(tool, opts) {
        if (opts?.name) {
          registeredTools.set(opts.name, tool);
        }
      },
    }),
  );
  return (name: string, context: OPluginToolContext = { config }) => {
    const factory = registeredTools.get(name);
    if (typeof factory !== "function") {
      throw new Error("Expected Tavily tools to register as runtime-context factories");
    }
    const tool = factory(context);
    if (Array.isArray(tool) || !tool) {
      throw new Error("Expected single Tavily tool definitions");
    }
    return tool;
  };
}
