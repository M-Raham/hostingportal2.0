import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withPermission } from "@/lib/withPermission";

// PUT /api/teams/:id/members
// Body: { employeeIds: number[] }  -> replaces membership set
async function setMembers(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const teamId = Number(params.id);
    const { employeeIds } = await req.json();

    if (!Number.isFinite(teamId) || !Array.isArray(employeeIds)) {
      return NextResponse.json({ ok:false, error:"Invalid payload" }, { status:400 });
    }

    const ids = [...new Set(employeeIds.map((n: any) => Number(n)).filter(Number.isFinite))];

    // validate all employees exist
    const found = await prisma.employee.findMany({ where: { id: { in: ids } }, select: { id: true } });
    const foundIds = new Set(found.map(f => f.id));
    const missing = ids.filter(id => !foundIds.has(id));
    if (missing.length) {
      return NextResponse.json({ ok:false, error:`Employees not found: ${missing.join(", ")}` }, { status:400 });
    }

    const res = await prisma.$transaction(async (tx) => {
      // delete all current members, then add new set
      await tx.teamMember.deleteMany({ where: { teamId } });
      if (ids.length) {
        await tx.teamMember.createMany({
          data: ids.map((employeeId) => ({ teamId, employeeId })),
          skipDuplicates: true,
        });
      }

      return tx.team.findUnique({
        where: { id: teamId },
        include: {
          teamLead: { include: { user: true } },
          _count: { select: { members: true } },
        },
      });
    });

    return NextResponse.json({ ok:true, data: res });
  } catch (e) {
    console.error("PUT /api/teams/:id/members error:", e);
    return NextResponse.json({ ok:false, error:"Failed to set team members" }, { status:400 });
  }
}

export const PUT = withPermission("teams", "update", setMembers);
