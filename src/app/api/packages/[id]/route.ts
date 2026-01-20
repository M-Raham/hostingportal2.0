import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withPermission } from "@/lib/withPermission";
import { z } from "zod";
import { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

// path param id
const Id = z.coerce.number().int().positive();

// accept number or string for money, keep as trimmed string (avoid float issues)
const MoneyLike = z
  .union([z.number(), z.string()])
  .transform((v) => (v === undefined ? undefined : String(v).trim()))
  .refine(
    (s) => s === undefined || /^(\d+)(\.\d{1,2})?$/.test(s),
    "expectedAmount must be a number with up to 2 decimal places"
  );

// Partial update; allow name, expectedAmount, and (optionally) categoryId
const PatchSchema = z
  .object({
    name: z.string().min(2).max(120).optional(),
    expectedAmount: MoneyLike.optional(),
    categoryId: z.coerce.number().int().positive().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.expectedAmount !== undefined ||
      data.categoryId !== undefined,
    {
      message:
        "At least one of name, expectedAmount, categoryId must be provided",
    }
  );

async function PATCH_(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = Id.parse(params.id);
    const payload = PatchSchema.parse(await req.json());

    // If categoryId is being changed, verify the category exists
    if (payload.categoryId !== undefined) {
      const exists = await prisma.packageCategory.findUnique({
        where: { id: payload.categoryId },
        select: { id: true },
      });
      if (!exists) {
        return NextResponse.json(
          { ok: false, error: "Category not found" },
          { status: 404 }
        );
      }
    }

    const data: Prisma.PackageUpdateInput = {};
    if (payload.name !== undefined) data.name = payload.name;
    if (payload.expectedAmount !== undefined) {
      data.expectedAmount = new Prisma.Decimal(payload.expectedAmount);
    }
    if (payload.categoryId !== undefined) {
      data.category = { connect: { id: payload.categoryId } };
    }

    const updated = await prisma.package.update({
      where: { id },
      data,
      include: { category: true },
    });

    return NextResponse.json({ ok: true, data: updated });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { ok: false, error: err.flatten() },
        { status: 400 }
      );
    }
    if (err?.code === "P2025") {
      // record not found
      return NextResponse.json(
        { ok: false, error: "Package not found" },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { ok: false, error: "Unexpected error updating package" },
      { status: 500 }
    );
  }
}

async function DELETE_(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = Id.parse(params.id);

    const deleted = await prisma.package.delete({
      where: { id },
    });

    return NextResponse.json({ ok: true, data: deleted });
  } catch (err: any) {
    if (err?.code === "P2025") {
      return NextResponse.json(
        { ok: false, error: "Package not found" },
        { status: 404 }
      );
    }
    if (err?.code === "P2003") {
      // foreign key constraint (e.g., PackageAssignment referencing this Package)
      return NextResponse.json(
        {
          ok: false,
          error:
            "Cannot delete this package because other records depend on it (e.g., assignments). Remove dependencies first.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { ok: false, error: "Unexpected error deleting package" },
      { status: 500 }
    );
  }
}

export const PATCH = withPermission("packages", "update", PATCH_);
export const DELETE = withPermission("packages", "delete", DELETE_);
