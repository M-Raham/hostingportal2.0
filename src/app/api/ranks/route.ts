import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withPermission } from "@/lib/withPermission";

async function listRanks() {
  const ranks = await prisma.rank.findMany({
    orderBy: [{ level: "desc" }, { name: "asc" }],
    select: { id: true, name: true, level: true },
  });
  return NextResponse.json({ ok: true, data: ranks });
}

export const GET = withPermission("ranks", "view", listRanks);

// POST { level: number }
// Creates (or upserts) a rank named `Rank ${level}` with the given level.
async function createRank(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const lvl = Number(body?.level);

  if (!Number.isFinite(lvl) || lvl <= 0) {
    return NextResponse.json({ ok: false, error: "Invalid level" }, { status: 400 });
  }

  const name = `Rank ${lvl}`;
  const rank = await prisma.rank.upsert({
    where: { name },
    update: { level: lvl },
    create: { name, level: lvl },
  });

  return NextResponse.json({ ok: true, data: rank }, { status: 201 });
}

export const POST = withPermission("ranks", "create", createRank);
