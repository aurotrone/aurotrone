export const AUROTRONE_ID_CALLBACK_KEY_PREFIX = "o.oId.callback.";
export const AUROTRONE_ID_CALLBACK_PATH = "/o-id/callback";

export type OIdCallbackMessage = {
  state: string | null;
  code: string | null;
  error: string | null;
};
