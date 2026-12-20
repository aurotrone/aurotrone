import { isDeepStrictEqual } from "node:util";
import { isRecord } from "@aurotrone/normalization-core/record-coerce";
import {
  isODeliveryMirrorAssistantMessage,
  AUROTRONE_TRANSCRIPT_ARTIFACT_API,
} from "../../shared/transcript-only-o-assistant.js";

export function messagesMatchForIdempotentReplay(stored: unknown, candidate: unknown): boolean {
  const storedDelivery = isRecord(stored) ? stored.oDelivery : undefined;
  const legacyMediaMirror =
    isRecord(stored) &&
    isODeliveryMirrorAssistantMessage(stored) &&
    (stored.api === AUROTRONE_TRANSCRIPT_ARTIFACT_API || stored.api === "openai-responses") &&
    (storedDelivery === undefined ||
      (isRecord(storedDelivery) && !Object.hasOwn(storedDelivery, "mediaUrls")));
  const serializedShape = (message: unknown, projectLegacyMedia = false): unknown => {
    if (!isRecord(message)) {
      return message;
    }
    const { timestamp: _timestamp, ...stable } = message;
    if (
      projectLegacyMedia &&
      isRecord(stable.oDelivery) &&
      Array.isArray(stable.oDelivery.mediaUrls) &&
      stable.oDelivery.mediaUrls.every((url) => typeof url === "string")
    ) {
      const { mediaUrls: _mediaUrls, ...delivery } = stable.oDelivery;
      if (storedDelivery === undefined && Object.keys(delivery).length === 0) {
        delete stable.oDelivery;
      } else {
        stable.oDelivery = delivery;
      }
    }
    const serialized = JSON.stringify(stable);
    return serialized === undefined ? undefined : JSON.parse(serialized);
  };
  return isDeepStrictEqual(serializedShape(stored), serializedShape(candidate, legacyMediaMirror));
}
