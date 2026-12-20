import { getRootOptionAwareCommandPath } from "o/plugin-sdk/cli-argv";
import type { OPluginApi } from "o/plugin-sdk/plugin-entry";

const descriptor = {
  name: "teamsmeetings",
  description: "Join and manage Microsoft Teams meeting guests",
  hasSubcommands: true,
  machineOutput: ({ argv }: { argv: readonly string[] }) =>
    getRootOptionAwareCommandPath(argv, 2).length === 2,
} as const;

export const TEAMS_MEETINGS_CLI_METADATA = {
  id: "teams-meetings",
  name: "Microsoft Teams meetings",
  description: "Microsoft Teams meetings CLI metadata",
  descriptor,
  register(api: OPluginApi) {
    api.registerCli(() => {}, { descriptors: [descriptor] });
  },
};

export default TEAMS_MEETINGS_CLI_METADATA;
