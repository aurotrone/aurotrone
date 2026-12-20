import {
  closeOStateDatabaseAsync,
  closeOStateDatabaseForTest,
} from "../state/o-state-db.js";

export async function closeStateDatabaseForTest(): Promise<void> {
  await closeOStateDatabaseAsync();
  closeOStateDatabaseForTest();
}

export async function closeDatabaseTestCohorts(
  closers: Iterable<() => void | Promise<void>>,
): Promise<void> {
  for (const close of closers) {
    await close();
  }
}
