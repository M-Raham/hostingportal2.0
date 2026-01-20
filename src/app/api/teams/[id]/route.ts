import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withPermission } from "@/lib/withPermission";

// Build employeeId -> total team count (member + lead)
async function buildTeamCountsMap(employeeIds: number[]) {
  const map = new Map<number, number>();
  if (!employeeIds.length) return map;

  const [memberCounts, leadCounts] = await Promise.all([
    prisma.teamMember.groupBy({
      by: ["employeeId"],
      where: { employeeId: { in: employeeIds } },
      _count: { _all: true },
    }),
    prisma.team.groupBy({
      by: ["teamLeadId"],
      where: { teamLeadId: { in: employeeIds } },
      _count: { _all: true },
    }),
  ]);

  for (const r of memberCounts) {
    map.set(r.employeeId, (map.get(r.employeeId) ?? 0) + r._count._all);
  }
  for (const r of leadCounts) {
    const id = r.teamLeadId as number;
    map.set(id, (map.get(id) ?? 0) + r._count._all);
  }
  return map;
}

// Build employeeId -> teams[] (as {id, name, isLead})
async function buildTeamsMap(employeeIds: number[]) {
  const map = new Map<number, { id: number; name: string; isLead?: boolean }[]>();
  if (!employeeIds.length) return map;

  const [memberOf, leadOf] = await Promise.all([
    prisma.teamMember.findMany({
      where: { employeeId: { in: employeeIds } },
      include: { team: { select: { id: true, name: true } } },
    }),
    prisma.team.findMany({
      where: { teamLeadId: { in: employeeIds } },
      select: { id: true, name: true, teamLeadId: true },
    }),
  ]);

  for (const m of memberOf) {
    const arr = map.get(m.employeeId) ?? [];
    arr.push({ id: m.team.id, name: m.team.name, isLead: false });
    map.set(m.employeeId, arr);
  }
  for (const t of leadOf) {
    const id = t.teamLeadId!;
    const arr = map.get(id) ?? [];
    // Avoid duplicates if already added as member
    if (!arr.some(x => x.id === t.id)) arr.push({ id: t.id, name: t.name, isLead: true });
    else {
      // mark existing as lead if present
      const idx = arr.findIndex(x => x.id === t.id);
      arr[idx] = { ...arr[idx], isLead: true };
    }
    map.set(id, arr);
  }
  return map;
}

// GET /api/teams/:id
// ?includeOthers=1&includeTeamCounts=1&includeTeams=1
async function getTeam(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const teamId = Number(params.id);
    if (!Number.isFinite(teamId)) {
      return NextResponse.json({ ok: false, error: "Invalid team id" }, { status: 400 });
    }

    const { searchParams } = new URL(req.url);
    const includeOthers = !!searchParams.get("includeOthers");
    const includeTeamCounts = !!searchParams.get("includeTeamCounts");
    const includeTeams = !!searchParams.get("includeTeams");

    const team = await prisma.team.findUnique({
      where: { id: teamId },
      include: {
        teamLead: {
          include: {
            user: { select: { id: true, name: true, email: true } },
            role: { select: { id: true, name: true } },
            skills: {
              include: {
                skill: { select: { id: true, name: true } },
                proficiency: { select: { id: true, name: true, level: true } },
              },
            },
          },
        },
        members: {
          include: {
            employee: {
              include: {
                user: { select: { id: true, name: true, email: true } },
                role: { select: { id: true, name: true } },
                skills: {
                  include: {
                    skill: { select: { id: true, name: true } },
                    proficiency: { select: { id: true, name: true, level: true } },
                  },
                },
              },
            },
          },
        },
        _count: { select: { members: true } },
      },
    });

    if (!team) {
      return NextResponse.json({ ok: false, error: "Team not found" }, { status: 404 });
    }

    const leadEmployeeId = team.teamLead?.id ?? null;

    // Collect ids we will enrich with counts/teams
    const memberIds = team.members.map((m) => m.employeeId);
    const baseIds: number[] = [...memberIds];
    if (leadEmployeeId) baseIds.push(leadEmployeeId);

    // Counts/Teams maps
    const [countsMap, teamsMap] = await Promise.all([
      includeTeamCounts ? buildTeamCountsMap(baseIds) : Promise.resolve(new Map<number, number>()),
      includeTeams ? buildTeamsMap(baseIds) : Promise.resolve(new Map()),
    ]);

    // Build response
    const data: any = {
      id: team.id,
      name: team.name,
      membersCount: team._count.members,
      teamLead: team.teamLead
        ? {
            employeeId: team.teamLead.id,
            userId: team.teamLead.user.id,
            name: team.teamLead.user.name,
            email: team.teamLead.user.email,
            role: team.teamLead.role?.name ?? null,
            skills:
              team.teamLead.skills?.map((s) => ({
                id: s.skill.id,
                name: s.skill.name,
                proficiency: s.proficiency?.name ?? null,
                proficiencyLevel: s.proficiency?.level ?? null,
              })) ?? [],
            teamCount: includeTeamCounts ? countsMap.get(team.teamLead.id) ?? 0 : undefined,
            teams: includeTeams ? teamsMap.get(team.teamLead.id) ?? [] : undefined,
          }
        : null,
      members: team.members.map((m) => ({
        employeeId: m.employeeId,
        userId: m.employee.user.id,
        name: m.employee.user.name,
        email: m.employee.user.email,
        role: m.employee.role?.name ?? null,
        skills: m.employee.skills.map((s) => ({
          id: s.skill.id,
          name: s.skill.name,
          proficiency: s.proficiency?.name ?? null,
          proficiencyLevel: s.proficiency?.level ?? null,
        })),
        teamCount: includeTeamCounts ? countsMap.get(m.employeeId) ?? 0 : undefined,
        teams: includeTeams ? teamsMap.get(m.employeeId) ?? [] : undefined,
      })),
    };

    if (includeOthers) {
      // Exclude current members + current lead
      const exclude = new Set<number>(memberIds);
      if (leadEmployeeId) exclude.add(leadEmployeeId);

      const others = await prisma.employee.findMany({
        where: { id: { notIn: Array.from(exclude) } },
        include: {
          user: { select: { id: true, name: true, email: true } },
          role: { select: { id: true, name: true } },
          skills: {
            include: {
              skill: { select: { id: true, name: true } },
              proficiency: { select: { id: true, name: true, level: true } },
            },
          },
        },
        orderBy: { id: "asc" },
      });

      // If we also want counts/teams for "others"
      const othersIds = others.map((e) => e.id);
      const [othersCounts, othersTeams] = await Promise.all([
        includeTeamCounts ? buildTeamCountsMap(othersIds) : Promise.resolve(new Map<number, number>()),
        includeTeams ? buildTeamsMap(othersIds) : Promise.resolve(new Map()),
      ]);

      data.others = others.map((e) => ({
        employeeId: e.id,
        userId: e.user.id,
        name: e.user.name,
        email: e.user.email,
        role: e.role?.name ?? null,
        skills:
          e.skills?.map((s) => ({
            id: s.skill.id,
            name: s.skill.name,
            proficiency: s.proficiency?.name ?? null,
            proficiencyLevel: s.proficiency?.level ?? null,
          })) ?? [],
        teamCount: includeTeamCounts ? othersCounts.get(e.id) ?? 0 : undefined,
        teams: includeTeams ? othersTeams.get(e.id) ?? [] : undefined,
      }));
    }

    return NextResponse.json({ ok: true, data });
  } catch (e) {
    console.error("GET /api/teams/:id error:", e);
    return NextResponse.json({ ok: false, error: "Failed to load team" }, { status: 500 });
  }
}

async function updateTeam(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const teamId = Number(params.id);
    const { name } = await req.json();
    if (!Number.isFinite(teamId)) {
      return NextResponse.json({ ok: false, error: "Invalid team id" }, { status: 400 });
    }
    if (!name?.trim()) {
      return NextResponse.json({ ok: false, error: "Team name is required" }, { status: 400 });
    }
    const updated = await prisma.team.update({
      where: { id: teamId },
      data: { name: String(name).trim() },
      select: { id: true, name: true, updatedAt: true },
    });
    return NextResponse.json({ ok: true, data: updated });
  } catch (e: any) {
    const msg = e?.code === "P2002" ? "Team name already exists" : "Failed to update team";
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}

async function deleteTeam(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const teamId = Number(params.id);
    if (!Number.isFinite(teamId)) {
      return NextResponse.json({ ok: false, error: "Invalid team id" }, { status: 400 });
    }
    await prisma.team.delete({ where: { id: teamId } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("DELETE /api/teams/:id error:", e);
    return NextResponse.json({ ok: false, error: "Failed to delete team" }, { status: 400 });
  }
}

export const GET = withPermission("teams", "view", getTeam);
export const PATCH = withPermission("teams", "update", updateTeam);
export const DELETE = withPermission("teams", "delete", deleteTeam);
