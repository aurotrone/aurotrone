import { createSubsystemLogger } from "o/plugin-sdk/runtime-env";

export const slackInboundLog = createSubsystemLogger("gateway/channels/slack").child("inbound");
