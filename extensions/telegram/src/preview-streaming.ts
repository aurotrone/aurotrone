import {
  resolveChannelPreviewStreamMode,
  type StreamingMode,
} from "o/plugin-sdk/channel-outbound";

export function resolveTelegramPreviewStreamMode(
  params: {
    streaming?: unknown;
  } = {},
): StreamingMode {
  return resolveChannelPreviewStreamMode(params, "progress");
}
