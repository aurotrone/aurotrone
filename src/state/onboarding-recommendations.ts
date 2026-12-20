import { resolveWorkspaceStateIdentity } from "../agents/workspace-state-identity.js";
import {
  ONBOARDING_RECOMMENDATIONS_STATE_KEY_PREFIX,
  prepareOnboardingRecommendationOffer,
  prepareOnboardingRecommendationPending,
  type OnboardingRecommendationsRecord,
  type WriteOnboardingRecommendationsOfferParams,
  type AcknowledgeOnboardingRecommendationsParams,
  type UpdatePendingOnboardingRecommendationsParams,
  type ClearPendingOnboardingRecommendationsParams,
} from "./onboarding-recommendations.contract.js";
import { executeExistingOStateRead } from "./o-state-db-readonly.js";
import type { OStateDatabaseOptions } from "./o-state-db.js";
import { captureOStateWorkerContext } from "./o-state-worker-context.js";
import { executeOStateWorker } from "./o-state-worker-store.js";

export type {
  OnboardingRecommendationMatch,
  OnboardingRecommendationsRecord,
} from "./onboarding-recommendations.contract.js";

export function createOnboardingRecommendationsStore(params: {
  workspaceDir: string;
  database?: Pick<OStateDatabaseOptions, "path" | "env">;
}) {
  const { workspaceKey } = resolveWorkspaceStateIdentity(params.workspaceDir);
  const configKey = `${ONBOARDING_RECOMMENDATIONS_STATE_KEY_PREFIX}${workspaceKey}`;
  const database = params.database ?? {};
  return {
    read: async (): Promise<OnboardingRecommendationsRecord | null> => {
      const result = await executeExistingOStateRead(database, {
        type: "onboardingRecommendations.read",
        configKey,
      });
      if (result === undefined) {
        return null;
      }
      return result.record;
    },
    writeOffer: (offer: WriteOnboardingRecommendationsOfferParams) => {
      const captured = prepareOnboardingRecommendationOffer(offer);
      const context = captureOStateWorkerContext(database);
      return executeOStateWorker(context, {
        type: "onboardingRecommendations.writeOffer",
        input: { workspaceKey, params: captured },
      });
    },
    acknowledge: (options: AcknowledgeOnboardingRecommendationsParams = {}) => {
      const context = captureOStateWorkerContext(database);
      const captured = { ...options, nowMs: options.nowMs ?? Date.now() };
      return executeOStateWorker(context, {
        type: "onboardingRecommendations.acknowledge",
        input: { workspaceKey, params: captured },
      });
    },
    updatePending: (options: UpdatePendingOnboardingRecommendationsParams) => {
      const captured = prepareOnboardingRecommendationPending(options);
      const context = captureOStateWorkerContext(database);
      return executeOStateWorker(context, {
        type: "onboardingRecommendations.updatePending",
        input: { workspaceKey, params: captured },
      });
    },
    clearPending: (options: ClearPendingOnboardingRecommendationsParams) => {
      const context = captureOStateWorkerContext(database);
      return executeOStateWorker(context, {
        type: "onboardingRecommendations.clearPending",
        input: { workspaceKey, params: options },
      });
    },
    clear: () => {
      return executeOStateWorker(captureOStateWorkerContext(database), {
        type: "onboardingRecommendations.clear",
        input: { workspaceKey },
      });
    },
  };
}

export type OnboardingRecommendationsStore = ReturnType<
  typeof createOnboardingRecommendationsStore
>;
