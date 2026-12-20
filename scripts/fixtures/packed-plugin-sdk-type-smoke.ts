import { defineToolPlugin } from "o/plugin-sdk/tool-plugin";
import {
  startWebSocketKeepalive,
  type WebSocketKeepaliveSocket,
} from "o/plugin-sdk/websocket-runtime";
import "./packed-plugin-sdk-setup-consumer.js";

declare const legacySocket: {
  readyState: number;
  bufferedAmount: number;
  ping(data?: undefined, mask?: undefined, callback?: (error?: Error) => void): void;
  on(event: "pong", listener: () => void): void;
  off(event: "pong" | "close", listener: () => void): void;
  once(event: "close", listener: () => void): void;
  terminate(): void;
};
startWebSocketKeepalive(legacySocket);
declare const inputs: { [K in "ping" | "on" | "off"]: Parameters<WebSocketKeepaliveSocket[K]> };
legacySocket.ping(...inputs.ping);
legacySocket.on(...inputs.on);
legacySocket.off(...inputs.off);

type PublicPluginSdkModules = [
  typeof import("o/plugin-sdk/core"),
  typeof import("o/plugin-sdk/channel-entry-contract"),
  typeof import("o/plugin-sdk/config-contracts"),
  typeof import("o/plugin-sdk/plugin-entry"),
  typeof import("o/plugin-sdk/runtime-env"),
  typeof import("o/plugin-sdk/tool-plugin"),
];

const resolvedModules = null as unknown as PublicPluginSdkModules;
void resolvedModules;
void defineToolPlugin;
