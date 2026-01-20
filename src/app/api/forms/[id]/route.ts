// api/forms/[id]/route.ts

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withPermission } from "@/lib/withPermission";
import { z } from "zod";

const OptionInput = z.object({
  text: z.string().min(1),
  optionType: z.enum(["TEXT", "URL"]).default("TEXT"), // slug, will be mapped to OptionType.id
});

const QuestionInput = z.object({
  name: z.string().min(1),
  // slug, will be mapped to ResponseType.id
  responseType: z.enum(["TEXT", "OPTION", "MULTI_COLOR"]).default("TEXT"),
  allowMultipleOptions: z.boolean().default(false),
  options: z.array(OptionInput).optional().default([]),
});

const QuestionTypeInput = z.object({
  name: z.string().min(1),
  questions: z.array(QuestionInput).optional().default([]),
});

const UpsertFormInput = z.object({
  name: z.string().min(1),
  isGlobal: z.boolean().optional().default(false),
  questionTypes: z.array(QuestionTypeInput).optional().default([]),
});

type Params = { params: { id: string } };

const norm = (s: string) => s.trim().toLowerCase();

/** Load required ResponseType + OptionType rows by slug and return id maps */
async function loadTypeMaps(payload: z.infer<typeof UpsertFormInput>) {
  const responseTypeSlugs = new Set<string>();
  const optionTypeSlugs = new Set<string>();

  for (const qt of payload.questionTypes) {
    for (const q of qt.questions) {
      responseTypeSlugs.add(norm(q.responseType));
      if (norm(q.responseType) === "option") {
        for (const o of q.options) optionTypeSlugs.add(norm(o.optionType));
      }
    }
  }

  const [respTypes, optTypes] = await Promise.all([
    responseTypeSlugs.size
      ? prisma.responseType.findMany({
          where: { slug: { in: Array.from(responseTypeSlugs) } },
          select: { id: true, slug: true },
        })
      : Promise.resolve([]),
    optionTypeSlugs.size
      ? prisma.optionType.findMany({
          where: { slug: { in: Array.from(optionTypeSlugs) } },
          select: { id: true, slug: true },
        })
      : Promise.resolve([]),
  ]);

  const respMap = Object.fromEntries(respTypes.map((r) => [r.slug, r.id]));
  const optMap = Object.fromEntries(optTypes.map((o) => [o.slug, o.id]));

  const missingResp = Array.from(responseTypeSlugs).filter((s) => respMap[s] == null);
  const missingOpt = Array.from(optionTypeSlugs).filter((s) => optMap[s] == null);

  if (missingResp.length) {
    throw new Error(
      `Unknown responseType slug(s): ${missingResp.join(", ")}. Seed them in ResponseType first.`
    );
  }
  if (missingOpt.length) {
    throw new Error(
      `Unknown optionType slug(s): ${missingOpt.join(", ")}. Seed them in OptionType first.`
    );
  }

  return { respMap, optMap };
}

/** GET /api/forms/:id — read template (staff) */
async function getForm(_req: NextRequest, { params }: Params) {
  const id = Number(params.id);
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const form = await prisma.form.findUnique({
    where: { id },
    include: {
      questionTypes: {
        orderBy: { id: "asc" },
        include: {
          questions: {
            orderBy: { id: "asc" },
            include: {
              responseType: true, // include to show slug/label if needed
              options: { orderBy: { id: "asc" }, include: { optionType: true } },
            },
          },
        },
      },
    },
  });

  if (!form) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(form);
}

// Use singular "form" to match your permission seeds (resource keys are normalized in withPermission anyway)
export const GET = withPermission("forms", "view", getForm);

/** PUT /api/forms/:id — update template (staff) */
async function updateForm(req: NextRequest, { params }: Params) {
  const id = Number(params.id);
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  try {
    const data = UpsertFormInput.parse(await req.json());

    const exists = await prisma.form.findUnique({ where: { id }, select: { id: true } });
    if (!exists) return NextResponse.json({ error: "Not found" }, { status: 404 });

    // Map slugs -> ids for relations
    const { respMap, optMap } = await loadTypeMaps(data);

    const result = await prisma.$transaction(async (tx) => {
      // Update form basics
      await tx.form.update({
        where: { id },
        data: { name: data.name, isGlobal: data.isGlobal ?? false },
      });

      // Rebuild structure
      await tx.option.deleteMany({
        where: { question: { questionType: { formId: id } } },
      });
      await tx.question.deleteMany({ where: { questionType: { formId: id } } });
      await tx.questionType.deleteMany({ where: { formId: id } });

      // Create new graph
      for (const qt of data.questionTypes) {
        const createdQt = await tx.questionType.create({
          data: { name: qt.name, formId: id },
        });

        for (const q of qt.questions) {
          const responseTypeId = respMap[norm(q.responseType)];
          const createdQ = await tx.question.create({
            data: {
              name: q.name,
              allowMultipleOptions: q.allowMultipleOptions,
              responseTypeId, // << relation id instead of string
              questionTypeId: createdQt.id,
            },
          });

          if (norm(q.responseType) === "option" && q.options.length > 0) {
            await tx.option.createMany({
              data: q.options.map((o) => ({
                text: o.text,
                optionTypeId: optMap[norm(o.optionType)], // << relation id instead of string
                questionId: createdQ.id,
              })),
            });
          }
        }
      }

      return tx.form.findUnique({ where: { id }, select: { id: true } });
    });

    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }
}

export const PUT = withPermission("forms", "update", updateForm);

/** DELETE /api/forms/:id — delete template (staff) */
async function deleteForm(_req: NextRequest, { params }: Params) {
  const id = Number(params.id);
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  try {
    // Clean nested data first to avoid FK issues (in case onDelete not set to Cascade)
    await prisma.option.deleteMany({
      where: { question: { questionType: { formId: id } } },
    });
    await prisma.question.deleteMany({ where: { questionType: { formId: id } } });
    await prisma.questionType.deleteMany({ where: { formId: id } });
    await prisma.form.delete({ where: { id } });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}

export const DELETE = withPermission("forms", "delete", deleteForm);
