export function worktreeSnapshotBase(ref: string, commit: string): string {
  return ref.startsWith("refs/o/snapshots/clean-v1/") ? commit : `${commit}^`;
}
