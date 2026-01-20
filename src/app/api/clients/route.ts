// app/api/clients/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withPermission } from "@/lib/withPermission";
import { z } from "zod";
import { hashPassword } from "@/lib/hash";
import { Prisma } from "@prisma/client";

/* ========= Zod DTOs ========= */

const PackageStatus = z.enum([
  "NOT_STARTED",
  "IN_PROGRESS",
  "UNDER_REVIEW",
  "SENT_TO_CLIENT",
  "COMPLETED",
]);

const PackageSelectionInput = z.object({
  categoryId: z.number().int().optional().nullable(),
  packageId: z.number().int().optional().nullable(),
  expectedAmount: z.number().optional().nullable(),
  customPrice: z.string().optional().nullable(),
  status: PackageStatus.optional().nullable(),
});

const CreateClientInput = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().optional().nullable(),
  password: z.string().optional().nullable(),
  companyName: z.string().optional().nullable(),
  packages: z.array(PackageSelectionInput).optional().default([]),
  forms: z.array(z.number().int()).optional().default([]),
});

/* ========= Helpers ========= */

async function replaceOrgForms(organizationId: number, formIds: number[]) {
  const ids = (Array.isArray(formIds) ? formIds : []).map(Number).filter(Boolean);
  await prisma.formAssignment.deleteMany({ where: { organizationId } });
  if (ids.length) {
    await prisma.formAssignment.createMany({
      data: ids.map((formId) => ({ organizationId, formId })),
      skipDuplicates: true,
    });
  }
}

async function replaceOrgPackages(
  organizationId: number,
  inputs: z.infer<typeof PackageSelectionInput>[]
) {
  await prisma.packageAssignment.deleteMany({ where: { organizationId } });

  const payload = (inputs || []).filter((p) => !!p?.packageId);
  if (!payload.length) return;

  const wantedSlugs = Array.from(
    new Set(
      payload.map((p) => p.status || "IN_PROGRESS").filter(Boolean) as z.infer<
        typeof PackageStatus
      >[]
    )
  );

  const statusRows = await prisma.packageStatus.findMany({
    where: { slug: { in: wantedSlugs } },
    select: { id: true, slug: true },
  });

  const statusIdBySlug = new Map(statusRows.map((r) => [r.slug, r.id]));

  let inProgressId = statusIdBySlug.get("IN_PROGRESS");
  if (!inProgressId) {
    const s = await prisma.packageStatus.findUnique({
      where: { slug: "IN_PROGRESS" },
    });
    inProgressId = s?.id;
  }

  const rows = payload.map((p) => {
    const expected = Number(p.expectedAmount ?? 0);
    const statusSlug = (p.status ?? "IN_PROGRESS") as z.infer<typeof PackageStatus>;
    const statusId = statusIdBySlug.get(statusSlug) ?? inProgressId ?? undefined;

    return {
      organizationId,
      packageId: Number(p.packageId),
      expectedAmount: new Prisma.Decimal(isFinite(expected) ? expected : 0),
      amountPaid: new Prisma.Decimal(0),
      statusId,
    };
  });

  if (rows.length) {
    await prisma.packageAssignment.createMany({ data: rows });
  }
}

/* ========= GET /api/clients — list (Admin/Staff) ========= */
async function listClients() {
  const items = await prisma.client.findMany({
    orderBy: [{ updatedAt: "desc" }],
    include: {
      user: { select: { name: true, email: true, phone: true } },
      organizations: {
        select: { id: true, name: true, isActive: true, createdAt: true },
      },
    },
  });

  const data = items.map((c) => ({
    id: c.id,
    name: c.user?.name ?? "",
    email: c.user?.email ?? "",
    phone: c.user?.phone ?? "",
    companyName: c.companyName ?? "",
    organizations: c.organizations.map((o) => ({
      id: o.id,
      name: o.name,
      isActive: o.isActive,
      createdAt: o.createdAt,
    })),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }));

  return NextResponse.json({ data });
}

/* ========= POST /api/clients — create (Admin/Staff) ========= */
async function createClient(req: NextRequest) {
  const body = CreateClientInput.parse(await req.json());

  const pwd = body.password?.trim() || Math.random().toString(36).slice(2) + "A!";
  const passwordHash = await hashPassword(pwd);

  // 1. Create User + Client
  const user = await prisma.user.create({
    data: {
      name: body.name,
      email: body.email,
      phone: body.phone || null,
      password: passwordHash,
      type: "CLIENT",
      client: {
        create: {
          companyName: body.companyName || null,
        },
      },
    },
    include: { client: true },
  });

  const client = user.client!;
  // 2. Create a default Organization for this Client
  const org = await prisma.organization.create({
    data: {
      name: body.companyName || `${body.name}'s Organization`,
      slug: `${user.id}-${Date.now()}`,
      clientId: client.id,
      primaryOwnerId: user.id,
      isActive: true,
    },
  });

  // 3. Assign Packages
  await replaceOrgPackages(org.id, body.packages || []);

  // 4. Assign Forms
  await replaceOrgForms(org.id, body.forms || []);

  return NextResponse.json({ id: client.id, organizationId: org.id }, { status: 201 });
}

/* ========= EXPORT ========= */
export const GET = withPermission("clients", "view", listClients);
export const POST = withPermission("clients", "create", createClient);
