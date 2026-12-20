import type { OPluginApi } from "o/plugin-sdk/channel-plugin-common";
import { definePluginEntry } from "o/plugin-sdk/core";

export function registerReefCliMetadata(api: OPluginApi) {
  api.registerCli(
    async ({ program }) => {
      const { registerReefCli } = await import("./src/cli.js");
      registerReefCli({ program });
    },
    {
      descriptors: [
        {
          name: "reef",
          description: "Register on a Reef relay and manage guarded auro-to-auro friendships",
          hasSubcommands: true,
        },
      ],
    },
  );
}

export default definePluginEntry({
  id: "reef",
  name: "Reef",
  description: "Guarded end-to-end encrypted auro channel",
  register: registerReefCliMetadata,
});
