export const replyCallbackCustody = Symbol.for("o.replyCallbackCustody");
export type ReplyCallbackCustodyBinding = {
  [replyCallbackCustody]?: { retain: () => () => void };
};
