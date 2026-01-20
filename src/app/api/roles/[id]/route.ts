// src/app/api/roles/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type UpdateBody = { name?: string };

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> } // Next.js 15: params is a Promise
) {
  try {
    const { id } = await ctx.params;
    const roleId = Number(id);
    if (!id || Number.isNaN(roleId)) {
      return NextResponse.json({ error: "Invalid role id" }, { status: 400 });
    }

    const role = await prisma.role.findUnique({
      where: { id: roleId },
      select: { id: true, name: true },
    });

    if (!role) {
      return NextResponse.json({ error: "Role not found" }, { status: 404 });
    }

    return NextResponse.json(role);
  } catch (e: any) {
    console.error("GET /api/roles/[id] error:", e);
    return NextResponse.json(
      { error: e?.message ?? "Failed to load role" },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const roleId = Number(id);
    if (!id || Number.isNaN(roleId)) {
      return NextResponse.json({ error: "Invalid role id" }, { status: 400 });
    }

    const body = (await req.json()) as UpdateBody;
    const name = (body?.name ?? "").trim();
    if (!name) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    // ensure exists
    const exists = await prisma.role.findUnique({ where: { id: roleId } });
    if (!exists) {
      return NextResponse.json({ error: "Role not found" }, { status: 404 });
    }

    const updated = await prisma.role.update({
      where: { id: roleId },
      data: { name },
      select: { id: true, name: true },
    });

    return NextResponse.json(updated);
  } catch (e: any) {
    console.error("PUT /api/roles/[id] error:", e);
    return NextResponse.json(
      { error: e?.message ?? "Failed to update role" },
      { status: 500 }
    );
  }
}

// Optional: DELETE for completeness
export async function DELETE(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const roleId = Number(id);
    if (!id || Number.isNaN(roleId)) {
      return NextResponse.json({ error: "Invalid role id" }, { status: 400 });
    }

    await prisma.role.delete({ where: { id: roleId } });
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error("DELETE /api/roles/[id] error:", e);
    return NextResponse.json(
      { error: e?.message ?? "Failed to delete role" },
      { status: 500 }
    );
  }
}
