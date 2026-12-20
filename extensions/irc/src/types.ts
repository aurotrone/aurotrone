import type { BaseProbeResult } from "o/plugin-sdk/channel-contract";
import type { OConfig } from "o/plugin-sdk/config-contracts";
import type { IrcAccountConfigInput } from "./config-schema.js";

export type IrcChannelConfig = NonNullable<NonNullable<IrcAccountConfigInput["groups"]>[string]>;
export type IrcNickServConfig = NonNullable<IrcAccountConfigInput["nickserv"]>;
export type IrcAccountConfig = Omit<IrcAccountConfigInput, "groups"> & {
  defaultTo?: string;
  groups?: Record<string, IrcChannelConfig>;
};

type IrcConfig = IrcAccountConfig & {
  accounts?: Record<string, IrcAccountConfig>;
  defaultAccount?: string;
};

export type CoreConfig = OConfig & {
  channels?: OConfig["channels"] & {
    irc?: IrcConfig;
  };
};

export type IrcInboundMessage = {
  messageId: string;
  target: string;
  rawTarget?: string;
  senderNick: string;
  senderUser?: string;
  senderHost?: string;
  text: string;
  timestamp: number;
  isGroup: boolean;
};

export type IrcProbe = BaseProbeResult<string> & {
  host: string;
  port: number;
  tls: boolean;
  nick: string;
  latencyMs?: number;
};
