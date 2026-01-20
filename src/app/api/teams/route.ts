import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withPermission } from "@/lib/withPermission";

const baseTeamSelect = {
  id: true,
  name: true,
  createdAt: true,
  updatedAt: true,
  teamLead: {
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
  },
  _count: { select: { members: true } },
} as const;

// GET /api/teams  -> requires teams_view
async function listTeams(_req: NextRequest) {
  try {
    const teams = await prisma.team.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        teamLead: { include: { user: true } },
        _count: { select: { members: true } },
      },
    });

    // shape for table
    const data = teams.map((t) => ({
      id: t.id,
      name: t.name,
      teamLeadName: t.teamLead?.user?.name || null,
      membersCount: t._count.members,
      createdAt: t.createdAt,
    }));

    return NextResponse.json({ ok: true, data });
  } catch (e) {
    console.error("GET /api/teams error:", e);
    return NextResponse.json({ ok: false, error: "Failed to load teams" }, { status: 500 });
  }
}

// POST /api/teams -> requires teams_create
// Body: { name: string }
async function createTeam(req: NextRequest) {
  try {
    const { name } = await req.json();
    if (!name?.trim()) {
      return NextResponse.json({ ok: false, error: "Team name is required" }, { status: 400 });
    }
    const created = await prisma.team.create({
      data: { name: String(name).trim() },
      select: baseTeamSelect,
    });
    return NextResponse.json({ ok: true, data: created }, { status: 201 });
  } catch (e: any) {
    const msg = e?.code === "P2002" ? "Team name already exists" : "Failed to create team";
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}

export const GET = withPermission("teams", "view", listTeams);
export const POST = withPermission("teams", "create", createTeam);
