import type { OConfig } from "o/plugin-sdk/config-contracts";

export type WhatsAppAccountConfig = NonNullable<
  NonNullable<NonNullable<OConfig["channels"]>["whatsapp"]>["accounts"]
>[string];
