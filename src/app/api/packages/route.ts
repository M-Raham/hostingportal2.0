import { NextResponse, NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withPermission } from "@/lib/withPermission";
import { z } from "zod";
import { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

// Accept number or string, keep as trimmed string to avoid float precision loss
const moneyString = z.union([z.number(), z.string()]).transform((v) => String(v).trim());

const CreatePackageSchema = z.object({
  categoryId: z.union([z.number(), z.string()]).transform((v) => Number(v)).pipe(z.number().int().positive()),
  name: z.string().min(2).max(120),
  expectedAmount: moneyString.refine(
    (s) => /^(\d+)(\.\d{1,2})?$/.test(s),
    "expectedAmount must be a number with up to 2 decimal places"
  ),
});

async function createPackage(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const parsed = CreatePackageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { categoryId, name, expectedAmount } = parsed.data;

  // Ensure category exists (PackageCategory)
  const category = await prisma.packageCategory.findUnique({ where: { id: categoryId } });
  if (!category) {
    return NextResponse.json({ ok: false, error: "Category not found" }, { status: 404 });
  }

  // Create Package
  const created = await prisma.package.create({
    data: {
      categoryId,
      name,
      // expectedAmount is Decimal(12,2) in schema
      expectedAmount: new Prisma.Decimal(expectedAmount),
    },
  });

  return NextResponse.json({ ok: true, data: created }, { status: 201 });
}

async function listPackages() {
  const packs = await prisma.package.findMany({
    orderBy: [{ categoryId: "asc" }, { name: "asc" }],
    include: {
      category: true, // helpful to show category name alongside
    },
  });
  return NextResponse.json({ ok: true, data: packs });
}

export const POST = withPermission("packages", "create", createPackage);
export const GET = withPermission("packages", "view", listPackages);
