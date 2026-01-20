  // app/api/forms/route.ts
  import { NextRequest, NextResponse } from "next/server";
  import { prisma } from "@/lib/prisma";
  import { withPermission } from "@/lib/withPermission";
  import { z } from "zod";

  /* ========= Zod DTOs ========= */

  const OptionInput = z.object({
    text: z.string().min(1),
    optionType: z.enum(["TEXT", "URL"]).default("TEXT"),
  });
  const QuestionInput = z.object({
    name: z.string().min(1),
    responseType: z.enum(["TEXT", "OPTION", "MULTI_COLOR"]).default("TEXT"),
    allowMultipleOptions: z.boolean().default(false),
    options: z.array(OptionInput).optional().default([]),
  });
  const QuestionTypeInput = z.object({
    name: z.string().min(1),
    questions: z.array(QuestionInput).optional().default([]),
  });
  const CreateFormInput = z.object({
    name: z.string().min(1),
    isGlobal: z.boolean().optional().default(false),
    questionTypes: z.array(QuestionTypeInput).optional().default([]),
  });

  /* ========= Utils / helpers ========= */

  const norm = (s: string) => s.trim().toLowerCase();

  async function ensureBaseTypes() {
    // idempotent: creates if missing, updates label if present
    await prisma.$transaction(async (tx) => {
      for (const r of [
        { slug: "text",        label: "Text" },
        { slug: "option",      label: "Option" },
        { slug: "multi_color", label: "Multi Color" },
      ]) {
        await tx.responseType.upsert({
          where: { slug: r.slug },
          update: { label: r.label },
          create: r,
        });
      }
      for (const o of [
        { slug: "text", label: "Text" },
        { slug: "url",  label: "URL"  },
      ]) {
        await tx.optionType.upsert({
          where: { slug: o.slug },
          update: { label: o.label },
          create: o,
        });
      }
    });
  }

  async function loadTypeMaps(payload: z.infer<typeof CreateFormInput>) {
    await ensureBaseTypes();

    const respSlugs = new Set<string>();
    const optSlugs = new Set<string>();

    for (const qt of payload.questionTypes) {
      for (const q of qt.questions) {
        respSlugs.add(norm(q.responseType));
        if (norm(q.responseType) === "option") {
          for (const o of q.options) optSlugs.add(norm(o.optionType));
        }
      }
    }

    const [respTypes, optTypes] = await Promise.all([
      prisma.responseType.findMany({
        where: { slug: { in: Array.from(respSlugs) } },
        select: { id: true, slug: true },
      }),
      prisma.optionType.findMany({
        where: { slug: { in: Array.from(optSlugs) } },
        select: { id: true, slug: true },
      }),
    ]);

    const respMap = Object.fromEntries(respTypes.map((r) => [r.slug, r.id]));
    const optMap = Object.fromEntries(optTypes.map((o) => [o.slug, o.id]));

    const missingResp = Array.from(respSlugs).filter((s) => respMap[s] == null);
    const missingOpt = Array.from(optSlugs).filter((s) => optMap[s] == null);
    if (missingResp.length) throw new Error(`Unknown responseType slug(s): ${missingResp.join(", ")}`);
    if (missingOpt.length) throw new Error(`Unknown optionType slug(s): ${missingOpt.join(", ")}`);

    return { respMap, optMap };
  }

  /* ========= GET /api/forms — list ========= */

  async function listForms(req: NextRequest) {
    const sp = req.nextUrl.searchParams;
    const isGlobalParam = sp.get("isGlobal");
    const where =
      isGlobalParam === null
        ? {}
        : {
            isGlobal:
              isGlobalParam === "true"
                ? true
                : isGlobalParam === "false"
                ? false
                : undefined,
          };

    const items = await prisma.form.findMany({
      where,
      select: { id: true, name: true, isGlobal: true, createdAt: true, updatedAt: true },
      orderBy: [{ updatedAt: "desc" }],
    });
    return NextResponse.json(items);
  }

  // Keep "forms" to match your seeded/global permission keys
  export const GET = withPermission("forms", "view", listForms);

  /* ========= POST /api/forms — create ========= */

  async function createForm(req: NextRequest) {
    try {
      const data = CreateFormInput.parse(await req.json());

      // Resolve slugs -> ids (and auto-seed if missing)
      const { respMap, optMap } = await loadTypeMaps(data);

      const created = await prisma.form.create({
        data: {
          name: data.name,
          isGlobal: data.isGlobal ?? false,
          questionTypes: {
            create: data.questionTypes.map((qt) => ({
              name: qt.name,
              questions: {
                create: qt.questions.map((q) => {
                  const responseTypeId = respMap[norm(q.responseType)];
                  const isOption = norm(q.responseType) === "option";
                  return {
                    name: q.name,
                    allowMultipleOptions: q.allowMultipleOptions,
                    responseTypeId, // ← use FK id, not connect by slug
                    ...(isOption && q.options.length
                      ? {
                          options: {
                            create: q.options.map((o) => ({
                              text: o.text,
                              optionTypeId: optMap[norm(o.optionType)], // ← FK id
                            })),
                          },
                        }
                      : {}),
                  };
                }),
              },
            })),
          },
        },
        select: { id: true },
      });

      return NextResponse.json(created, { status: 201 });
    } catch (e: any) {
      return NextResponse.json({ error: e?.message ?? "Invalid payload" }, { status: 400 });
    }
  }

  export const POST = withPermission("forms", "create", createForm);
