import type { OConfig } from "o/plugin-sdk/config-contracts";

type SignalChannelConfig = Exclude<NonNullable<OConfig["channels"]>["signal"], undefined>;

export type SignalAccountConfig = Omit<SignalChannelConfig, "accounts" | "defaultAccount">;

export type SignalTransportConfig = NonNullable<SignalChannelConfig["transport"]>;
