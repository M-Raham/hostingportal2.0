// src/lib/rbac.ts
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect, notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";

/* ---------- normalizers ---------- */
const norm = (x: string) => (x || "").trim().toLowerCase();
const snake = (x: string) =>
  norm(x).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/_{2,}/g, "_");
const canonResource = (r: string) => snake(r);

/* ---------- DB fetcher ---------- */
async function fetchUserPermissions(
  userId: number,
  resource: string,
  actions: string[]
): Promise<{ resource: string; action: string }[]> {
  const R = canonResource(resource);

  // Fetch all permissions granted via the user's employee role
  const rolePerms = await prisma.permission.findMany({
    where: {
      role: {
        employees: {
          some: { userId },
        },
      },
      resource: R,
      action: { in: actions.map(norm) },
    },
    select: { resource: true, action: true },
  });

  return rolePerms;
}

/* ---------- public guard ---------- */
/**
 * requirePermission()
 * - Checks if a logged-in user (via NextAuth session) has permission for a specific resource/action
 * - Uses global RBAC: User → Employee → Role → Permission
 * - Example: await requirePermission("packages", "update")
 */
export async function requirePermission(
  resource: string,
  action:
    | "view"
    | "create"
    | "update"
    | "delete"
    | "any"
    | (string & {}),
  opts?: { isOwner?: boolean }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");

  const userId = Number(session.user.id);
  if (!userId || Number.isNaN(userId)) redirect("/login");

  const CRUD = ["view", "create", "update", "delete"];
  const actions = action === "any" ? CRUD : [action];
  const R = canonResource(resource);

  if (action === "any") {
    // Allow if ANY of the CRUD actions exist for this role
    const rolePerms = await fetchUserPermissions(userId, R, CRUD);
    if (rolePerms.length > 0) return;
    notFound();
    return;
  }

  // Single action
  const perms = await fetchUserPermissions(userId, R, actions);
  if (perms.length === 0) {
    notFound(); // or redirect("/403")
  }
}
