// lib/withPermission.ts
import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";

/* ---------- helpers ---------- */
const norm = (x: string) => (x || "").trim().toLowerCase();
const snake = (x: string) =>
  norm(x).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/_{2,}/g, "_");
const canonResource = (r: string) => snake(r);
const actionKey = (resource: string, action: string) =>
  `${canonResource(resource)}_${norm(action)}`;

function has(perms: string[], resource: string, action: string) {
  if (!Array.isArray(perms) || perms.length === 0) return false;
  return perms.includes(actionKey(resource, action));
}

/**
 * Middleware wrapper for API route handlers.
 * Enforces RBAC permission presence from JWT (populated by NextAuth).
 * Example:
 *   export const GET = withPermission("packages", "view", async (req) => {...});
 */
export function withPermission<
  A extends "view" | "create" | "update" | "delete" | string
>(
  resource: string,
  action: A,
  handler: (req: NextRequest, ctx: any) => Promise<Response> | Response
) {
  return async (req: NextRequest, ctx: any) => {
    try {
      const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
      if (!token || !(token as any).id) {
        return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
      }

      const perms: string[] = ((token as any).perms as string[]) || [];
      const allowed = has(perms, resource, String(action));

      if (!allowed) {
        return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
      }

      return handler(req, ctx);
    } catch (err) {
      console.error("[withPermission] error:", err);
      return NextResponse.json(
        { ok: false, error: "Internal server error" },
        { status: 500 }
      );
    }
  };
}
