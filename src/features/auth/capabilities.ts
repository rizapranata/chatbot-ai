import type { Role } from "./contracts";

// Shared by UI and server; callers must obtain the role from verified identity.
export function canManageResearch(role: Role): role is "ADMIN" | "RESEARCHER" {
  return role === "ADMIN" || role === "RESEARCHER";
}

export function canAdministerAccounts(role: Role): role is "ADMIN" {
  return role === "ADMIN";
}
