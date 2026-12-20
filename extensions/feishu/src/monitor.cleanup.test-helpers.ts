import { closeOStateDatabaseForTest } from "o/plugin-sdk/channel-ingress-test-runtime";
import { closeOStateDatabaseAsync } from "o/plugin-sdk/sqlite-runtime-testing";
import { botOpenIds } from "./monitor.state.js";

export async function cleanupFeishuMonitorStateForTests(): Promise<void> {
  botOpenIds.clear();
  await closeOStateDatabaseAsync();
  closeOStateDatabaseForTest();
}
