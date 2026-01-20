// api/client/forms/[id]/route.ts

import { NextRequest, NextResponse } from "next/server";
import { requireClient } from "@/lib/clientAuth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { z } from "zod";

type Params = { params: { id: string } };

// GET - Get form structure and existing answers
export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { client } = await requireClient(req);
    const formId = Number(params.id);

    if (!Number.isFinite(formId)) {
      return NextResponse.json({ error: "Invalid form ID" }, { status: 400 });
    }

    // Get form with access check
    const form = await prisma.form.findUnique({
      where: { id: formId },
      include: {
        questionTypes: {
          orderBy: { id: "asc" },
          include: {
            questions: {
              orderBy: { id: "asc" },
              include: {
                options: { orderBy: { id: "asc" } },
              },
            },
          },
        },
        assignments: {
          where: { clientId: client.id },
        },
      },
    });

    if (!form) {
      return NextResponse.json({ error: "Form not found" }, { status: 404 });
    }

    // Check access: either global or specifically assigned
    const hasAccess = form.isGlobal || form.assignments.length > 0;
    if (!hasAccess) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Get existing answers for this client
    const questionIds = form.questionTypes.flatMap((qt) =>
      qt.questions.map((q) => q.id)
    );

    const answers = await prisma.clientAnswer.findMany({
      where: {
        clientId: client.id,
        questionId: { in: questionIds },
      },
    });

    // Create a map for easy lookup
    const answerMap: Record<number, any> = {};
    answers.forEach((a) => {
      answerMap[a.questionId] = {
        text: a.text,
        selectedOptions: (a.meta as any)?.selectedOptions || [],
      };
    });

    return NextResponse.json({
      form: {
        id: form.id,
        name: form.name,
        questionTypes: form.questionTypes,
      },
      answers: answerMap,
    });
  } catch (error: any) {
    const status = error.message === "Unauthorized" ? 401 : 403;
    return NextResponse.json({ error: error.message }, { status });
  }
}

// POST - Save answers
const AnswerSchema = z.object({
  questionId: z.number(),
  text: z.string().optional().nullable(),
  selectedOptions: z.array(z.number()).optional(), // option IDs for OPTION/MULTI_COLOR
});

const SaveAnswersSchema = z.object({
  answers: z.array(AnswerSchema),
});

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { client } = await requireClient(req);
    const formId = Number(params.id);

    if (!Number.isFinite(formId)) {
      return NextResponse.json({ error: "Invalid form ID" }, { status: 400 });
    }

    const body = await req.json();
    const parsed = SaveAnswersSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { answers } = parsed.data;

    // Verify access to this form
    const form = await prisma.form.findUnique({
      where: { id: formId },
      include: {
        assignments: { where: { clientId: client.id } },
      },
    });

    if (!form || (!form.isGlobal && form.assignments.length === 0)) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Save all answers
    await Promise.all(
      answers.map((answer) =>
        prisma.clientAnswer.upsert({
          where: {
            clientId_questionId: {
              clientId: client.id,
              questionId: answer.questionId,
            },
          },
          create: {
            clientId: client.id,
            questionId: answer.questionId,
            text: answer.text || null,
            meta:
              answer.selectedOptions !== undefined
                ? ({
                    selectedOptions: answer.selectedOptions,
                  } as Prisma.InputJsonValue)
                : Prisma.DbNull,
          },
          update: {
            text: answer.text || null,
            meta:
              answer.selectedOptions !== undefined
                ? ({
                    selectedOptions: answer.selectedOptions,
                  } as Prisma.InputJsonValue)
                : Prisma.DbNull,
          },
        })
      )
    );

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    const status = error.message === "Unauthorized" ? 401 : 403;
    return NextResponse.json({ error: error.message }, { status });
  }
}
