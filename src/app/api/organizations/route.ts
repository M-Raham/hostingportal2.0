// app/api/organizations/route.ts
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

/** ========= Helpers ========= */
const json = (data: any, init?: ResponseInit) => NextResponse.json(data, init);

const toNumber = z.preprocess(
  (v) => (typeof v === "string" ? Number(v) : v),
  z.number().nonnegative()
);

function parsePagination(req: NextRequest) {
  const url = new URL(req.url);
  const page = Math.max(1, Number(url.searchParams.get("page") || 1));
  const pageSize = Math.min(
    100,
    Math.max(1, Number(url.searchParams.get("pageSize") || 20))
  );
  const q = (url.searchParams.get("q") || "").trim();
  return { page, pageSize, q };
}

/** ========= Zod Schemas ========= */
const PkgRow = z.object({
  packageId: z.number().int(),
  expectedAmount: toNumber.optional(), // if missing, we’ll use Package.expectedAmount
  amountPaid: toNumber.default(0),
  statusSlug: z.string().trim().toLowerCase().default("not_started"),
});

export const CreateBody = z.object({
  organizationName: z.string().min(1, "Organization name is required"),
  organizationSlug: z.string().min(1, "Organization slug is required"),
  clientId: z.number().int().positive("Client ID must be a positive integer"),
  packages: z.array(PkgRow).default([]),
  formIds: z.array(z.number().int()).default([]),
});

export type CreateBodyType = z.infer<typeof CreateBody>;

// -----------------------------------------------------------------------------

/** ========= GET /api/organizations =========
 * List with pagination & search
 */
export async function GET(req: NextRequest) {
  try {
    const { page, pageSize, q } = parsePagination(req);

    const where: Prisma.OrganizationWhereInput =
      q.length > 0
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { slug: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {};

    const [total, rows] = await Promise.all([
      prisma.organization.count({ where }),
      prisma.organization.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          client: {
            include: {
              user: { select: { name: true, email: true, phone: true } },
            },
          },
          _count: {
            select: {
              packageAssignments: true,
              formAssignments: true,
              members: true,
            },
          },
        },
      }),
    ]);

    const data = rows.map((o) => ({
      id: o.id,
      name: o.name,
      slug: o.slug,
      isActive: o.isActive,
      welcomeMsg: o.welcomeMsg,
      clientId: o.clientId,
      clientName: o.client?.user?.name ?? "",
      clientEmail: o.client?.user?.email ?? "",
      clientPhone: o.client?.user?.phone ?? "",
      packagesCount: o._count.packageAssignments,
      formsCount: o._count.formAssignments,
      membersCount: o._count.members,
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
    }));

    return json({
      data,
      meta: { page, pageSize, total, pages: Math.ceil(total / pageSize) },
    });
  } catch (e: any) {
    return json(
      { error: e?.message || "Failed to list organizations" },
      { status: 500 }
    );
  }
}

// -----------------------------------------------------------------------------

/** ========= POST /api/organizations =========
 * Create org + package/form assignments
 */
export async function POST(req: NextRequest) {
  let body: any;
  try {
    // Attempt to parse the JSON body
    body = await req.json();
  } catch (e) {
    // Handle non-JSON or empty body
    return json(
      { error: "Invalid JSON body or missing Content-Type header." },
      { status: 400 }
    );
  }

  try {
    const parsed = CreateBody.safeParse(body);
    if (!parsed.success) {
      // This is the block that returned your original error
      return json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const { organizationName, organizationSlug, clientId, packages, formIds } =
      parsed.data; // Verify client exists

    const client = await prisma.client.findUnique({
      where: { id: clientId },
      select: { id: true },
    });
    if (!client) {
      return json(
        { error: "Client not found with the provided ID." },
        { status: 400 }
      );
    } // Preload status map (e.g. not_started, in_progress, etc.)

    const statuses = await prisma.packageStatus.findMany({
      select: { id: true, slug: true },
    });
    const statusMap = new Map(statuses.map((s) => [s.slug, s.id]));
    const defaultStatusId = statusMap.get("not_started") ?? undefined;

    const created = await prisma.$transaction(async (tx) => {
      // 1) Create organization
      const org = await tx.organization.create({
        data: {
          name: organizationName,
          slug: organizationSlug,
          clientId,
          isActive: true,
        },
        select: { id: true, name: true, slug: true, clientId: true },
      }); // 2) Package assignments

      if (packages.length) {
        // Fetch base expected amounts for rows that didn't provide one
        const missingIds = packages
          .filter((p) => p.expectedAmount === undefined)
          .map((p) => p.packageId);

        let baseMap = new Map<number, Prisma.Decimal>();
        if (missingIds.length) {
          const found = await tx.package.findMany({
            where: { id: { in: missingIds } },
            select: { id: true, expectedAmount: true },
          });
          baseMap = new Map(found.map((p) => [p.id, p.expectedAmount]));
        }

        await tx.packageAssignment.createMany({
          data: packages.map((p) => ({
            organizationId: org.id,
            packageId: p.packageId,
            expectedAmount:
              p.expectedAmount !== undefined
                ? new Prisma.Decimal(p.expectedAmount)
                : baseMap.get(p.packageId) ?? new Prisma.Decimal(0),
            amountPaid: new Prisma.Decimal(p.amountPaid ?? 0),
            statusId: statusMap.get(p.statusSlug) ?? defaultStatusId,
          })),
        });
      } // 3) Form assignments

      if (formIds.length) {
        await tx.formAssignment.createMany({
          data: formIds.map((formId) => ({ organizationId: org.id, formId })),
          skipDuplicates: true, // respects @@unique([formId, organizationId])
        });
      }

      return org;
    });

    return json(
      { data: created, detail: "Organization created successfully" },
      { status: 201 }
    );
  } catch (e: any) {
    if (e?.code === "P2002") {
      // Unique constraint (e.g., slug)
      const t = Array.isArray(e?.meta?.target)
        ? e.meta.target.join(",")
        : String(e?.meta?.target ?? "");
      const msg = t.includes("slug")
        ? "Organization slug already exists"
        : "Organization name already exists";
      return json({ error: msg }, { status: 400 });
    }
    console.error("POST /api/organizations error:", e); // Log the server-side error
    return json(
      { error: e?.message || "Failed to create organization" },
      { status: 500 }
    ); // Changed status to 500 for unhandled server errors
  }
}
