import type { OConfig } from "../config/types.o.js";

export function createAdminMemberRoleConfig(): OConfig {
  return {
    gateway: {
      roles: {
        default: "member",
        definitions: {
          admin: { scopes: ["operator.admin"], agents: "*", sessions: { others: "write" } },
          member: { scopes: ["operator.read"], agents: [], sessions: { others: "none" } },
        },
      },
    },
  };
}
