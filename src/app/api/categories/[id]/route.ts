// /app/api/categories/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withPermission } from "@/lib/withPermission";
import { z } from "zod";

const Id = z.coerce.number().int().positive();
const Patch = z.object({
  name: z.string().min(2).max(100),
});

async function PATCH_(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const id = Id.parse(params.id);
    const data = Patch.parse(await req.json());

    const updated = await prisma.packageCategory.update({
      where: { id },
      data,
    });

    return NextResponse.json({ ok: true, data: updated });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ ok: false, error: err.flatten() }, { status: 400 });
    }
    if (err?.code === "P2025") {
      return NextResponse.json({ ok: false, error: "Category not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: false, error: "Failed to update category" }, { status: 500 });
  }
}

async function DELETE_(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const id = Id.parse(params.id);

    const deleted = await prisma.packageCategory.delete({
      where: { id },
    });

    return NextResponse.json({ ok: true, data: deleted });
  } catch (err: any) {
    if (err?.code === "P2025") {
      return NextResponse.json({ ok: false, error: "Category not found" }, { status: 404 });
    }
    if (err?.code === "P2003") {
      return NextResponse.json(
        {
          ok: false,
          error: "Cannot delete category because it still has linked packages. Remove those first.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: false, error: "Failed to delete category" }, { status: 500 });
  }
}

export const PATCH = withPermission("categories", "update", PATCH_);
export const DELETE = withPermission("categories", "delete", DELETE_);
