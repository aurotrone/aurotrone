import type { OIdProfileRoleAssignment } from "../../state/user-profile-o-id.types.js";
import type { UserProfileRoleChange } from "../../state/user-profile-writes.js";

export type PreparedMemberRole = {
  assignment: OIdProfileRoleAssignment;
  assertCurrent: () => void;
  onRoleCommitted: (change: UserProfileRoleChange) => void;
  settle: (recoveredCommit?: boolean) => Promise<void>;
};
