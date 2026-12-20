import {
  closeOStateDatabaseForTest,
  openOStateDatabase,
} from "../state/o-state-db.js";

export function initializeExistingUpdateProfile(env: NodeJS.ProcessEnv = process.env): void {
  openOStateDatabase({ env });
  closeOStateDatabaseForTest();
}
