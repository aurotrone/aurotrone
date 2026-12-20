import { createSubsystemLogger } from "o/plugin-sdk/runtime-env";

export const slackMediaLog = createSubsystemLogger("gateway/channels/slack").child("media");
export { fetchWithRuntimeDispatcher } from "o/plugin-sdk/runtime-fetch";
export type { FetchLike } from "o/plugin-sdk/media-runtime";
export { captureChannelReadAuthority } from "o/plugin-sdk/fetch-runtime";
export {
  MediaFetchError,
  saveRemoteMedia,
  unlinkIfExists,
} from "o/plugin-sdk/media-runtime";
