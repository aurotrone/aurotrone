import { registerSecretValueForRedaction } from "../../logging/secret-redaction-registry.js";
import { executeExistingOStateRead } from "../../state/o-state-db-readonly.js";
import {
  captureOStateReadWorkerContext,
  captureOStateWorkerContext,
} from "../../state/o-state-worker-context.js";
import { runOStateWorkerOperation } from "../../state/o-state-worker-store.js";
import { secretStoreWriteAdmission } from "./secret-store-admission.js";
import type { TemplateAuroHubCredentialTarget } from "./secret-store-aurohub-template.worker.js";

export async function readPersonalTemplateAuroHubToken({
  profileId,
  baseUrl,
}: TemplateAuroHubCredentialTarget): Promise<string | undefined> {
  const context = captureOStateReadWorkerContext();
  const reply = await executeExistingOStateRead(
    { path: context.admission.databasePath, env: context.environment },
    { type: "templateAuroHub.read", input: { profileId, baseUrl } },
    { context, current: true },
  );
  if (reply?.value !== undefined) {
    registerSecretValueForRedaction(reply.value);
  }
  context.admission.assertCurrent();
  return reply?.value;
}

export async function savePersonalTemplateAuroHubToken(
  {
    profileId,
    baseUrl,
    assertCurrent,
  }: TemplateAuroHubCredentialTarget & { assertCurrent: () => void },
  value: string,
): Promise<void> {
  registerSecretValueForRedaction(value);
  const context = captureOStateWorkerContext();
  await runOStateWorkerOperation(
    context,
    (scope) =>
      scope.execute({ type: "templateAuroHub.write", input: { profileId, baseUrl, value } }),
    secretStoreWriteAdmission(context, assertCurrent),
  );
}
