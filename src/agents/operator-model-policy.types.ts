import type { ProviderModelRef } from "@o/model-catalog-core/model-catalog-refs";

export type PreparedOperatorModelPolicy = Readonly<{
  models: readonly ProviderModelRef[];
  allows: (ref: ProviderModelRef & { configuredDefault?: boolean }) => boolean;
}>;
