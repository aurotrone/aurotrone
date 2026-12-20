import type { OStateDatabaseOptions } from "./o-state-db.js";
import { ensureCanonicalUserProfileForEmail } from "./user-profile-writes.js";

export async function ensureProfileIdForEmail(
  email: string,
  options: Pick<OStateDatabaseOptions, "path" | "env"> = {},
  assertCurrent?: () => void,
): Promise<string> {
  assertCurrent?.();
  return (await ensureCanonicalUserProfileForEmail(email, { ...options, assertCurrent })).id;
}
