import { buildChannelInboundEventContext as build } from "o/plugin-sdk/channel-inbound";
declare const injected: typeof build | undefined;
const builder = injected ?? build;
build({});
void builder;
