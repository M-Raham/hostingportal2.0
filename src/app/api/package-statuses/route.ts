import { NextResponse, NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withPermission } from "@/lib/withPermission";
import { z } from "zod";
import { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

/* ========= Schemas ========= */
const CreateStatusSchema = z.object({
  slug: z.string().min(2).max(64),
  label: z.string().min(2).max(120),
  sortOrder: z
    .union([z.number(), z.string()])
    .optional()
    .transform((v) => (v === undefined || v === "" ? undefined : Number(v)))
    .refine((v) => v === undefined || Number.isFinite(v!), "sortOrder must be a number"),
  isActive: z.coerce.boolean().optional(), // defaults to true below
});

/* ========= Handlers ========= */
async function createStatus(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const parsed = CreateStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { slug, label, sortOrder, isActive } = parsed.data;

  // Normalize slug: UPPER_SNAKE_CASE
  const normalizedSlug = slug.trim().toUpperCase().replace(/\s+/g, "_");

  try {
    const created = await prisma.packageStatus.create({
      data: {
        slug: normalizedSlug,
        label: label.trim(),
        sortOrder: sortOrder ?? 0,
        isActive: typeof isActive === "boolean" ? isActive : true,
      },
    });
    return NextResponse.json({ ok: true, data: created }, { status: 201 });
  } catch (err: any) {
    // Unique constraint on slug
    if (err?.code === "P2002") {
      return NextResponse.json(
        { ok: false, error: "A status with this slug already exists" },
        { status: 409 }
      );
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 400 });
    }
    console.error("POST /package-statuses error:", err);
    return NextResponse.json({ ok: false, error: "Failed to add status" }, { status: 500 });
  }
}

async function listStatuses() {
  const data = await prisma.packageStatus.findMany({
    orderBy: [{ sortOrder: "asc" }, { slug: "asc" }],
  });
  return NextResponse.json({ ok: true, data });
}

/* ========= Routes (with RBAC) ========= */
export const POST = withPermission("package_statuses", "create", createStatus);
export const GET = withPermission("package_statuses", "view", listStatuses);
