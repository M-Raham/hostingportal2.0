// app/api/organizations/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

/** ===== Zod Schemas (aligned to your Prisma schema) ===== */
const toNumber = z.preprocess(
  (v) => (typeof v === "string" ? Number(v) : v),
  z.number().nonnegative()
);

const PkgRow = z.object({
  packageId: z.number().int(),
  expectedAmount: toNumber.default(0),
  amountPaid: toNumber.default(0),
  statusSlug: z.string().trim().toLowerCase().default("not_started"),
});

const UpdateBody = z.object({
  // Organization fields (Org has no email/password in your schema)
  name: z.string().min(1).optional(),
  slug: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
  welcomeMsg: z.boolean().optional(),
  suspendedAt: z.string().datetime().nullable().optional(),
  suspensionReason: z.string().nullable().optional(),

  // Relations
  packages: z.array(PkgRow).optional(),
  formIds: z.array(z.number().int()).optional(),
});

const json = (data: any, init?: ResponseInit) => NextResponse.json(data, init);

/** ===== GET /api/organizations/[id] (detail) ===== */
export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = Number(params.id);
    if (!Number.isFinite(id)) return json({ error: "Invalid id" }, { status: { status: 400 } as any });

    const org = await prisma.organization.findUnique({
      where: { id },
      include: {
        client: {
          include: {
            user: { select: { name: true, email: true, phone: true } },
          },
        },
        packageAssignments: {
          include: {
            package: {
              select: {
                id: true,
                name: true,
                category: { select: { id: true, name: true } },
              },
            },
            status: { select: { slug: true, label: true } },
          },
        },
        formAssignments: {
          include: { form: { select: { id: true, name: true, isGlobal: true } } },
        },
      },
    });

    if (!org) return json({ error: "Not found" }, { status: { status: 404 } as any });

    return json({
      data: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        isActive: org.isActive,
        welcomeMsg: org.welcomeMsg,
        client: {
          id: org.clientId,
          name: org.client.user.name,
          email: org.client.user.email,
          phone: org.client.user.phone,
        },
        packages: org.packageAssignments.map((pa) => ({
          packageId: pa.package.id,
          packageName: pa.package.name,
          categoryId: pa.package.category?.id ?? null,
          categoryName: pa.package.category?.name ?? null,
          expectedAmount: pa.expectedAmount,
          amountPaid: pa.amountPaid,
          statusSlug: pa.status?.slug ?? null,
          statusLabel: pa.status?.label ?? null,
        })),
        forms: org.formAssignments.map((fa) => ({
          id: fa.form.id,
          name: fa.form.name,
          isGlobal: fa.form.isGlobal,
        })),
        suspendedAt: org.suspendedAt,
        suspensionReason: org.suspensionReason,
        createdAt: org.createdAt,
        updatedAt: org.updatedAt,
      },
    });
  } catch (e: any) {
    return json({ error: e?.message || "Failed to load organization" }, { status: { status: 500 } as any });
  }
}

/** ===== PATCH /api/organizations/[id] (update) ===== */
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = Number(params.id);
    if (!Number.isFinite(id)) return json({ error: "Invalid id" }, { status: { status: 400 } as any });

    const body = await req.json();
    const parsed = UpdateBody.safeParse(body);
    if (!parsed.success) {
      return json({ error: parsed.error.flatten() }, { status: { status: 400 } as any });
    }

    const { name, slug, isActive, welcomeMsg, suspendedAt, suspensionReason, packages, formIds } =
      parsed.data;

    await prisma.$transaction(async (tx) => {
      // Update org fields if provided
      const orgUpdate: any = {};
      if (typeof name === "string") orgUpdate.name = name;
      if (typeof slug === "string") orgUpdate.slug = slug;
      if (typeof isActive === "boolean") orgUpdate.isActive = isActive;
      if (typeof welcomeMsg === "boolean") orgUpdate.welcomeMsg = welcomeMsg;
      if (suspendedAt !== undefined) orgUpdate.suspendedAt = suspendedAt ? new Date(suspendedAt) : null;
      if (suspensionReason !== undefined) orgUpdate.suspensionReason = suspensionReason;

      if (Object.keys(orgUpdate).length > 0) {
        await tx.organization.update({ where: { id }, data: orgUpdate });
      }

      // Replace package assignments if provided
      if (packages) {
        await tx.packageAssignment.deleteMany({ where: { organizationId: id } });

        if (packages.length) {
          // Map statusSlug -> statusId
          const statuses = await tx.packageStatus.findMany({ select: { id: true, slug: true } });
          const statusMap = new Map(statuses.map((s) => [s.slug, s.id]));
          const defaultStatusId = statusMap.get("not_started") ?? null;

          await tx.packageAssignment.createMany({
            data: packages.map((p) => ({
              organizationId: id,
              packageId: p.packageId,
              expectedAmount: p.expectedAmount ?? 0,
              amountPaid: p.amountPaid ?? 0,
              statusId: statusMap.get(p.statusSlug) ?? defaultStatusId,
            })),
          });
        }
      }

      // Replace form assignments if provided
      if (formIds) {
        await tx.formAssignment.deleteMany({ where: { organizationId: id } });
        if (formIds.length) {
          // Optionally validate existence
          const existing = await tx.form.findMany({
            where: { id: { in: formIds } },
            select: { id: true },
          });
          const validIds = new Set(existing.map((f) => f.id));
          const rows = formIds
            .filter((fid) => validIds.has(fid))
            .map((formId) => ({ organizationId: id, formId }));

          if (rows.length) {
            await tx.formAssignment.createMany({ data: rows, skipDuplicates: true });
          }
        }
      }
    });

    return json({ detail: "Organization updated" });
  } catch (e: any) {
    // Unique constraint (e.g., slug)
    let msg = e?.message || "Failed to update organization";
    if (e?.code === "P2002") {
      const t = e?.meta?.target;
      const target = Array.isArray(t) ? t.join(",") : String(t || "");
      if (target.includes("slug")) msg = "Organization slug already exists";
      else msg = "Unique constraint failed";
    }
    return json({ error: msg }, { status: { status: 400 } as any });
  }
}
