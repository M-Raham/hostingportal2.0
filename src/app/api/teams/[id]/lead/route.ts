import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withPermission } from "@/lib/withPermission";

// PUT /api/teams/:id/lead
// Body: { employeeId: number }
async function setLead(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const teamId = Number(params.id);
    const { employeeId } = await req.json();

    if (!Number.isFinite(teamId) || !Number.isFinite(Number(employeeId))) {
      return NextResponse.json({ ok:false, error:"Invalid ids" }, { status:400 });
    }

    // ensure employee exists
    const emp = await prisma.employee.findUnique({ where: { id: Number(employeeId) }, include: { user: true } });
    if (!emp) return NextResponse.json({ ok:false, error:"Employee not found" }, { status:404 });

    const res = await prisma.$transaction(async (tx) => {
      // set team lead
      await tx.team.update({ where: { id: teamId }, data: { teamLeadId: emp.id } });

      // ensure lead is also a member (optional but handy)
      await tx.teamMember.upsert({
        where: { teamId_employeeId: { teamId, employeeId: emp.id } },
        update: {},
        create: { teamId, employeeId: emp.id },
      });

      return tx.team.findUnique({
        where: { id: teamId },
        include: { teamLead: { include: { user: true } }, _count: { select: { members: true } } },
      });
    });

    return NextResponse.json({ ok: true, data: res });
  } catch (e) {
    console.error("PUT /api/teams/:id/lead error:", e);
    return NextResponse.json({ ok:false, error:"Failed to assign team lead" }, { status:400 });
  }
}

export const PUT = withPermission("teams", "update", setLead);
