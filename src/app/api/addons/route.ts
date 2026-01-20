import { NextResponse, NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withPermission } from "@/lib/withPermission";
import { z } from "zod";

export const dynamic = "force-dynamic";

async function listAddons() {
  const addons = await prisma.addOn.findMany({ orderBy: { name: "asc" } });
  return NextResponse.json({ ok: true, data: addons });
}

const CreateAddonSchema = z.object({
  name: z.string().min(2).max(120),
  price: z.union([z.number(), z.string()]).transform((v) => Number(v)),
});

async function createAddon(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const parsed = CreateAddonSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { name, price } = parsed.data;

  const exists = await prisma.addOn.findUnique({ where: { name } });
  if (exists) {
    return NextResponse.json(
      { ok: false, error: "Add-on already exists" },
      { status: 409 }
    );
  }

  const created = await prisma.addOn.create({ data: { name, price } });
  return NextResponse.json({ ok: true, data: created }, { status: 201 });
}

export const GET = withPermission("packages", "view", listAddons);
export const POST = withPermission("packages", "create", createAddon);