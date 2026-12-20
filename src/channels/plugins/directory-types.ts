import type { OConfig } from "../../config/types.js";

export type DirectoryConfigParams = {
  cfg: OConfig;
  accountId?: string | null;
  query?: string | null;
  limit?: number | null;
};
