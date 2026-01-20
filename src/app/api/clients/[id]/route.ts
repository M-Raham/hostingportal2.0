// app/api/clients/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withPermission } from "@/lib/withPermission";
import { z } from "zod";

/* ========= Zod DTOs =========
   NOTE: In the current Prisma schema, package/form assignments are ORG-scoped.
   This endpoint will operate on the client's *primary* organization
   (first org by createdAt). If a client has multiple orgs, adjust as needed.
================================ */

const PackageSelectionInput = z.object({
  categoryId: z.number().int().optional().nullable(),
  packageId: z.number().int().optional().nullable(),
  expectedAmount: z.number().optional().nullable(),
  customPrice: z.string().optional().nullable(), // fallback if expectedAmount is not provided
  status: z.string().optional().nullable(), // slug of PackageStatus (e.g., "in_progress")
});

const PatchClientInput = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().optional().nullable(),
  packages: z.array(PackageSelectionInput).optional().default([]),
  forms: z.array(z.number().int()).optional().default([]), // array of form IDs
});

/* ========= Helpers ========= */

// Get the "primary" org for a client (oldest by createdAt)
async function getPrimaryOrgIdForClient(clientId: number) {
  const org = await prisma.organization.findFirst({
    where: { clientId },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return org?.id ?? null;
}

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

/** Resolve a PackageStatus by slug (case-insensitive). Returns its id or null. */
async function resolvePackageStatusId(slug?: string | null) {
  if (!slug) return null;
  const norm = slug.trim().toLowerCase();
  const status = await prisma.packageStatus.findFirst({
    where: { slug: norm },
    select: { id: true },
  });
  return status?.id ?? null;
}

function coerceExpectedAmount(p: z.infer<typeof PackageSelectionInput>) {
  if (typeof p.expectedAmount === "number" && !Number.isNaN(p.expectedAmount)) {
    return p.expectedAmount;
  }
  if (p.customPrice) {
    const n = Number(p.customPrice);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

async function replaceOrgPackages(
  organizationId: number,
  inputs: z.infer<typeof PackageSelectionInput>[]
) {
  // Wipe existing org-scoped assignments
  await prisma.addOnAssignment.deleteMany({
    where: { packageAssignment: { organizationId } },
  });
  await prisma.packageAssignment.deleteMany({ where: { organizationId } });

  const rows = (inputs || [])
    .map((p) => {
      if (!p?.packageId) return null;
      return {
        organizationId,
        packageId: Number(p.packageId),
        expectedAmount: coerceExpectedAmount(p),
        statusSlug: (p.status ?? "").trim() || null,
      };
    })
    .filter(Boolean) as Array<{
      organizationId: number;
      packageId: number;
      expectedAmount: number;
      statusSlug: string | null;
    }>;

  if (!rows.length) return;

  // Resolve status slugs to ids in parallel
  const resolved = await Promise.all(
    rows.map(async (r) => ({
      ...r,
      statusId: await resolvePackageStatusId(r.statusSlug),
    }))
  );

  await prisma.packageAssignment.createMany({
    data: resolved.map((r) => ({
      organizationId: r.organizationId,
      packageId: r.packageId,
      expectedAmount: r.expectedAmount,
      amountPaid: 0, // fresh assignment
      statusId: r.statusId ?? undefined, // allow null -> column stays null
    })),
    skipDuplicates: true,
  });
}

/* ========= GET /api/clients/[id] — read one (Admin/Staff) ========= */
async function getClient(_req: NextRequest, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!Number.isFinite(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  // Fetch client + their primary org (if any)
  const client = await prisma.client.findUnique({
    where: { id },
    select: {
      id: true,
      user: { select: { name: true, email: true, phone: true } },
      organizations: {
        orderBy: { createdAt: "asc" },
        take: 1,
        select: {
          id: true,
          packageAssignments: {
            select: {
              packageId: true,
              expectedAmount: true,
              statusId: true,
              package: { select: { categoryId: true } },
            },
          },
          formAssignments: {
            select: { formId: true, form: { select: { name: true, isGlobal: true } } },
          },
        },
      },
    },
  });

  if (!client) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const org = client.organizations[0];

  // Map statusId -> slug for UI
  let statusSlugById: Record<number, string> = {};
  if (org?.packageAssignments?.length) {
    const ids = Array.from(
      new Set(org.packageAssignments.map((pa) => pa.statusId).filter(Boolean) as number[])
    );
    if (ids.length) {
      const statuses = await prisma.packageStatus.findMany({
        where: { id: { in: ids } },
        select: { id: true, slug: true },
      });
      statusSlugById = Object.fromEntries(statuses.map((s) => [s.id, s.slug]));
    }
  }

  const dto = {
    id: client.id,
    name: client.user?.name ?? "",
    email: client.user?.email ?? "",
    phone: client.user?.phone ?? "",
    organizationId: org?.id ?? null,
    packages:
      org?.packageAssignments?.map((p) => ({
        categoryId: p.package?.categoryId ?? null,
        packageId: p.packageId ?? null,
        expectedAmount: Number(p.expectedAmount ?? 0),
        status: p.statusId ? statusSlugById[p.statusId] ?? null : null, // return slug
      })) ?? [],
    // UI accepts number[] for forms
    forms: org?.formAssignments?.map((fa) => fa.formId) ?? [],
  };

  return NextResponse.json({ client: dto });
}

/* ========= PATCH /api/clients/[id] — update (Admin/Staff) ========= */
async function patchClient(req: NextRequest, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!Number.isFinite(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const body = PatchClientInput.parse(await req.json());

  // Find backing userId to update identity fields
  const client = await prisma.client.findUnique({
    where: { id },
    select: { userId: true },
  });
  if (!client) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Update user (global)
  await prisma.user.update({
    where: { id: client.userId },
    data: { name: body.name, email: body.email, phone: body.phone || null },
  });

  // Resolve target org
  const organizationId = await getPrimaryOrgIdForClient(id);
  if (!organizationId) {
    // If no org exists yet for the client, create one quickly
    const created = await prisma.organization.create({
      data: {
        name: `${body.name}'s Workspace`,
        slug: `org-${id}-${Date.now()}`,
        clientId: id,
      },
      select: { id: true },
    });
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const _orgId = created.id;
  }

  const orgId = organizationId ?? (await getPrimaryOrgIdForClient(id))!;
  // Replace org-scoped packages & forms
  await replaceOrgPackages(orgId, body.packages || []);
  await replaceOrgForms(orgId, body.forms || []);

  return NextResponse.json({ ok: true });
}

export const GET = withPermission("client", "view", getClient);
export const PATCH = withPermission("client", "update", patchClient);
