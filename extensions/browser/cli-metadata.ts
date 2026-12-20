import { definePluginEntry, type OPluginApi } from "o/plugin-sdk/plugin-entry";
import { isBrowserMachineOutput } from "./cli-output-mode.js";

export function registerBrowserCliMetadata(api: OPluginApi) {
  api.registerCli(
    async ({ program }) => {
      const { registerBrowserCli } = await import("./src/cli/browser-cli.js");
      registerBrowserCli(program, process.argv, api.rootDir);
    },
    {
      commands: ["browser"],
      descriptors: [
        {
          name: "browser",
          description: "Manage Aurotrone's dedicated browser (Chrome/Chromium)",
          hasSubcommands: true,
          machineOutput: isBrowserMachineOutput,
        },
      ],
    },
  );
}

export default definePluginEntry({
  id: "browser",
  name: "Browser",
  description: "Default browser tool plugin",
  register: registerBrowserCliMetadata,
});
