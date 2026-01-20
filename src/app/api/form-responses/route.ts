import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Optional query params: ?clientId=123&formId=4
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get("clientId");
    const formId = searchParams.get("formId");

    const where: any = {};
    if (clientId) where.clientId = Number(clientId);

    const answers = await prisma.clientAnswer.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        client: {
          select: {
            id: true,
            user: { select: { name: true, email: true } }, // <- from User
          },
        },
        question: {
          select: {
            id: true,
            name: true, // question text
            questionType: {
              select: {
                id: true,
                name: true, // section name
                form: { select: { id: true, name: true } },
              },
            },
            options: {
              select: { id: true, text: true }, // <- Option has { id, text, optionType }
            },
          },
        },
      },
    });

    // Normalize meta.selectedOptions => option texts
    const normalized = answers.map((a) => {
      const form = a.question.questionType.form;

      const selectedIds =
        (a.meta as any)?.selectedOptions && Array.isArray((a.meta as any).selectedOptions)
          ? ((a.meta as any).selectedOptions as number[])
          : [];

      const optTextById = new Map<number, string>();
      for (const opt of a.question.options || []) {
        optTextById.set(opt.id, opt.text ?? `Option ${opt.id}`);
      }
      const selectedTexts = selectedIds.map((id) => optTextById.get(id) || `#${id}`);

      const clientDisplayName =
        a.client.user?.name ??
        a.client.user?.email?.split("@")[0] ??
        `Client ${a.client.id}`;

      return {
        id: a.id,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
        client: {
          id: a.client.id,
          name: clientDisplayName,
          email: a.client.user?.email ?? null,
        },
        form: {
          id: form.id,
          name: form.name,
        },
        section: {
          id: a.question.questionType.id,
          name: a.question.questionType.name,
        },
        question: {
          id: a.question.id,
          text: a.question.name,
        },
        answer: {
          text: a.text,
          selectedOptionIds: selectedIds,
          selectedOptionTexts: selectedTexts, // <- text, not label
        },
      };
    });

    const filtered = formId
      ? normalized.filter((r) => r.form.id === Number(formId))
      : normalized;

    return NextResponse.json(filtered);
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Failed to load responses" },
      { status: 500 }
    );
  }
}
