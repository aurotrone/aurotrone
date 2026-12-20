import {
  defineBundledChannelEntry,
  loadBundledEntryExportSync,
} from "o/plugin-sdk/channel-entry-contract";
import type { OPluginApi } from "o/plugin-sdk/channel-entry-contract";

function registerWhatsAppAgentTools(api: OPluginApi): void {
  const registerTool = loadBundledEntryExportSync<(api: OPluginApi) => void>(
    import.meta.url,
    {
      specifier: "./agent-tools-api.js",
      exportName: "registerWhatsAppAgentTools",
    },
  );
  registerTool(api);
}

export default defineBundledChannelEntry({
  id: "whatsapp",
  name: "WhatsApp",
  description: "WhatsApp channel plugin",
  importMetaUrl: import.meta.url,
  plugin: {
    specifier: "./channel-plugin-api.js",
    exportName: "whatsappPlugin",
  },
  runtime: {
    specifier: "./runtime-setter-api.js",
    exportName: "setWhatsAppRuntime",
  },
  registerFull: registerWhatsAppAgentTools,
});
