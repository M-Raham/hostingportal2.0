// app/api/roles/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const roles = await prisma.role.findMany({
    orderBy: { id: "asc" },
    include: { _count: { select: { permission: true } } },
  });

  const data = roles.map(r => ({
    id: r.id,
    name: r.name,
    permissionsCount: r._count.permission,
  }));

  return NextResponse.json({ data });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { name, permissions } = body as {
      name: string;
      permissions?: { resource: string; action: string }[];
    };

    if (!name?.trim()) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    const created = await prisma.role.create({
      data: {
        name: name.trim(),
        permission: permissions?.length
          ? {
              createMany: {
                data: permissions.map(p => ({
                  resource: p.resource,
                  action: p.action,
                })),
                skipDuplicates: true,
              },
            }
          : undefined,
      },
      include: { _count: { select: { permission: true } } },
    });

    return NextResponse.json(
      {
        id: created.id,
        name: created.name,
        permissionsCount: created._count.permission,
      },
      { status: 201 }
    );
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message ?? "Failed to create role" },
      { status: 500 }
    );
  }
}
