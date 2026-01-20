// app/api/roles/[id]/permissions/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SyncBody = { keys?: string[] };

function parseKeys(keys: unknown): { resource: string; action: string }[] {
  if (!Array.isArray(keys)) return [];
  const seen = new Set<string>();
  const out: { resource: string; action: string }[] = [];
  for (const raw of keys) {
    if (typeof raw !== "string") continue;
    const key = raw.trim();
    if (!key || seen.has(key)) continue;
    const [resource, action] = key.split(":");
    if (!resource || !action) continue;
    seen.add(key);
    out.push({ resource, action });
  }
  return out;
}

export async function PUT(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> } // 👈 Next.js 15: params is a Promise
) {
  try {
    const { id } = await ctx.params;       // 👈 await the params
    const roleId = Number(id);
    if (!id || Number.isNaN(roleId)) {
      return NextResponse.json({ error: "Invalid role id" }, { status: 400 });
    }

    // Ensure role exists
    const role = await prisma.role.findUnique({ where: { id: roleId } });
    if (!role) {
      return NextResponse.json({ error: "Role not found" }, { status: 404 });
    }

    const body = (await req.json()) as SyncBody;
    const wanted = parseKeys(body?.keys);

    // Load current permissions
    const current = await prisma.permission.findMany({
      where: { roleId },
      select: { id: true, resource: true, action: true },
    });

    const toDelete = current.filter(
      (c) => !wanted.some((w) => w.resource === c.resource && w.action === c.action)
    );
    const toCreate = wanted.filter(
      (w) => !current.some((c) => c.resource === w.resource && c.action === w.action)
    );

    await prisma.$transaction([
      ...(toDelete.length
        ? [prisma.permission.deleteMany({ where: { id: { in: toDelete.map((d) => d.id) } } })]
        : []),
      ...(toCreate.length
        ? [
            prisma.permission.createMany({
              data: toCreate.map((p) => ({ roleId, resource: p.resource, action: p.action })),
              skipDuplicates: true,
            }),
          ]
        : []),
    ]);

    const updated = await prisma.permission.findMany({
      where: { roleId },
      select: { resource: true, action: true },
      orderBy: [{ resource: "asc" }, { action: "asc" }],
    });

    return NextResponse.json({
      success: true,
      roleId,
      totalAssigned: updated.length,
      selected: updated.map((p) => `${p.resource}:${p.action}`),
    });
  } catch (e: any) {
    console.error("PUT /api/roles/[id]/permissions error:", e);
    return NextResponse.json(
      { error: e?.message ?? "Failed to update permissions" },
      { status: 500 }
    );
  }
}
