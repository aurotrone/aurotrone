import type { z } from "zod";
import type { SecretInput } from "./types.secrets.js";
import type { SsrFPolicyConfig } from "./types.ssrf.js";
import type { OSchemaShape } from "./zod-schema.root-shape.js";

type CronSchemaInput = NonNullable<z.input<typeof OSchemaShape.cron>>;

export type CronFailureAlertConfig = NonNullable<CronSchemaInput["failureAlert"]>;

export type CronFailureDestinationConfig = Pick<
  CronFailureAlertConfig,
  "channel" | "to" | "threadId" | "accountId" | "mode"
>;

export type CronDefaultDeliveryDestinationConfig = NonNullable<CronSchemaInput["delivery"]>;

export type CronConfig = Omit<CronSchemaInput, "webhookToken" | "webhookSsrfPolicy"> & {
  webhookToken?: SecretInput;
  webhookSsrfPolicy?: SsrFPolicyConfig;
};
