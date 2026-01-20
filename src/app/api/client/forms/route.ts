// src/app/api/client/forms/route.ts
import { NextRequest, NextResponse } from "next/server";
import { requireClient } from "@/lib/clientAuth";
import { prisma } from "@/lib/prisma";

type Status = "NOT_STARTED" | "DRAFT" | "SUBMITTED";

export async function GET(req: NextRequest) {
  try {
    const { client } = await requireClient(req);

    // 1) Get global forms + explicitly assigned forms (lightweight selects)
    const [globalForms, assignments] = await Promise.all([
      prisma.form.findMany({
        where: { isGlobal: true },
        select: {
          id: true,
          name: true,
          createdAt: true,
        },
        orderBy: { name: "asc" },
      }),
      prisma.formAssignment.findMany({
        where: { clientId: client.id },
        include: {
          form: {
            select: {
              id: true,
              name: true,
              createdAt: true,
            },
          },
        },
      }),
    ]);

    // 2) Collect all candidate form IDs (global + assigned)
    const allFormIds = [
      ...globalForms.map((f) => f.id),
      ...assignments.map((a) => a.form.id),
    ];

    if (allFormIds.length === 0) {
      return NextResponse.json([]);
    }

    // 3) Get question types for those forms (avoid relation join in groupBy)
    const questionTypes = await prisma.questionType.findMany({
      where: { formId: { in: allFormIds } },
      select: { id: true, formId: true },
    });

    const questionTypeIds = questionTypes.map((qt) => qt.id);

    // 4) Count questions per questionTypeId (no ambiguous joins)
    const questionCounts = questionTypeIds.length
      ? await prisma.question.groupBy({
          by: ["questionTypeId"],
          where: { questionTypeId: { in: questionTypeIds } },
          _count: { _all: true }, // count rows (safe, no ambiguous "id")
        })
      : [];

    // Build totals per formId
    const countsByQT = new Map<number, number>();
    for (const row of questionCounts) {
      countsByQT.set(row.questionTypeId, row._count._all);
    }

    const totalQuestionsByForm = new Map<number, number>();
    for (const qt of questionTypes) {
      const c = countsByQT.get(qt.id) ?? 0;
      totalQuestionsByForm.set(
        qt.formId,
        (totalQuestionsByForm.get(qt.formId) || 0) + c
      );
    }

    // 5) Pull client answers once, then aggregate per form
    const answers = await prisma.clientAnswer.findMany({
      where: { clientId: client.id },
      include: {
        question: {
          select: {
            questionType: {
              select: { formId: true },
            },
          },
        },
      },
    });

    const answeredByForm = new Map<number, number>();
    const lastUpdatedByForm = new Map<number, Date>();

    for (const a of answers) {
      const formId = a.question.questionType.formId;
      if (!allFormIds.includes(formId)) continue;

      // count answer
      answeredByForm.set(formId, (answeredByForm.get(formId) || 0) + 1);

      // track latest updatedAt
      const prev = lastUpdatedByForm.get(formId);
      const updated = (a as any).updatedAt ?? (a as any).createdAt ?? null;
      if (updated) {
        if (!prev || new Date(updated) > prev) {
          lastUpdatedByForm.set(formId, new Date(updated));
        }
      }
    }

    // 6) Compose final list (global + assigned), remove duplicates
    const rawForms = [
      ...globalForms.map((f) => ({
        ...f,
        isGlobal: true,
      })),
      ...assignments.map((a) => ({
        ...a.form,
        isGlobal: false,
      })),
    ];

    const uniqueForms = Array.from(new Map(rawForms.map((f) => [f.id, f])).values());

    // 7) Attach progress, derived status, and lastUpdated
    const result = uniqueForms.map((f) => {
      const total = totalQuestionsByForm.get(f.id) || 0;
      const answered = answeredByForm.get(f.id) || 0;

      let status: Status = "NOT_STARTED";
      if (total > 0) {
        if (answered === 0) status = "NOT_STARTED";
        else if (answered >= total) status = "SUBMITTED";
        else status = "DRAFT";
      } else {
        // no questions configured -> treat as NOT_STARTED
        status = "NOT_STARTED";
      }

      const lastUpdated = lastUpdatedByForm.get(f.id) || null;

      return {
        id: f.id,
        name: f.name,
        isGlobal: f.isGlobal,
        status,
        lastUpdated,
        // Optional extras if you want to show progress bars later
        answeredQuestions: answered,
        totalQuestions: total,
      };
    });

    return NextResponse.json(result);
  } catch (error: any) {
    const msg = typeof error?.message === "string" ? error.message : "Forbidden";
    const status = msg === "Unauthorized" ? 401 : 403;
    return NextResponse.json({ error: msg }, { status });
  }
}
