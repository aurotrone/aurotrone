import type { OConfig } from "o/plugin-sdk/config-contracts";

export type IMessageAccountConfig = Omit<
  NonNullable<NonNullable<OConfig["channels"]>["imessage"]>,
  "accounts" | "defaultAccount"
>;
