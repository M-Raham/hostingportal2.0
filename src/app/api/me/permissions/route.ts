// app/api/me/permissions/route.ts
import { NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";

/* ---------- helpers ---------- */
const norm = (x: string) => (x || "").trim().toLowerCase();
const snake = (x: string) =>
  norm(x).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/_{2,}/g, "_");
const canonResource = (r: string) => snake(r);
const actionKey = (resource: string, action: string) =>
  `${canonResource(resource)}_${norm(action)}`;

export async function GET(req: Request) {
  const token = await getToken({ req: req as any, secret: process.env.NEXTAUTH_SECRET });

  // Prefer JWT cache (already computed in auth callback)
  const tokenPerms: string[] = (token as any)?.perms ?? [];
  if (tokenPerms?.length) {
    return NextResponse.json({ permissions: tokenPerms }, { status: 200 });
  }

  // Fallback: compute on demand (rare)
  const session = await getServerSession(authOptions);
  const userId =
    (session as any)?.user?.id ?? (session as any)?.user?.userId ?? (token as any)?.id;
  if (!userId) {
    return NextResponse.json({ permissions: [] }, { status: 200 });
  }

  const uid = Number(userId);

  const [rolePerms, userPerms] = await Promise.all([
    prisma.permission.findMany({
      where: {
        role: { employees: { some: { userId: uid } } },
        effect: { allow: true },
      },
      select: { resource: true, action: true },
    }),
    prisma.userPermission.findMany({
      where: { userId: uid, effect: { allow: true } },
      select: { resource: true, action: true },
    }),
  ]);

  const keys = new Set<string>();
  for (const p of [...rolePerms, ...userPerms]) {
    const R = canonResource(p.resource);
    const A = norm(p.action);
    if (R && A) keys.add(actionKey(R, A));
  }

  return NextResponse.json({ permissions: Array.from(keys) }, { status: 200 });
}
