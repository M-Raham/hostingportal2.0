import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withPermission } from "@/lib/withPermission";
import { z } from "zod";

export const dynamic = "force-dynamic";

const Id = z.coerce.number().int().positive();

const PatchSchema = z
  .object({
    name: z.string().min(2).max(120).optional(),
    price: z.union([z.number(), z.string()]).transform((v) => (v === undefined ? undefined : Number(v))).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field (name, price) must be provided",
  });

async function PATCH_(req: NextRequest, { params }: { params: { id: string } }) {
  const id = Id.parse(params.id);
  const payload = PatchSchema.parse(await req.json());

  // Optional: Enforce unique name if you want parity with create route
  // if (payload.name) {
  //   const existing = await prisma.addOn.findUnique({ where: { name: payload.name } });
  //   if (existing && existing.id !== id) {
  //     return NextResponse.json({ ok: false, error: "Add-on with this name already exists" }, { status: 409 });
  //   }
  // }

  const updated = await prisma.addOn.update({
    where: { id },
    data: payload,
  });

  return NextResponse.json({ ok: true, data: updated });
}

async function DELETE_(_req: NextRequest, { params }: { params: { id: string } }) {
  const id = Id.parse(params.id);

  const deleted = await prisma.addOn.delete({
    where: { id },
  });

  return NextResponse.json({ ok: true, data: deleted });
}

export const PATCH = withPermission("packages", "update", PATCH_);
export const DELETE = withPermission("packages", "delete", DELETE_);
