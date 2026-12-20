import type { MarkdownTableMode } from "./types.base.js";
import type { OConfig } from "./types.o.js";

export type ResolveMarkdownTableModeParams = {
  cfg?: Partial<OConfig>;
  channel?: string | null;
  accountId?: string | null;
  supportsBlockTables?: boolean;
};

export type ResolveMarkdownTableMode = (
  params: ResolveMarkdownTableModeParams,
) => MarkdownTableMode;
