// lib/portal.ts
import { slugifyRole } from "./slugify";

type Type = "ADMIN" | "EMPLOYEE" | "CLIENT";

export function portalPath(type?: Type, roleName?: string | null) {
  if (type === "ADMIN") return "/admin";
  if (type === "EMPLOYEE") return `/employee/${slugifyRole(roleName)}`;
  if (type === "CLIENT") return "/client";
  return "/login";
}
