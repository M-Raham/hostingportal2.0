// src/app/api/me/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route"; // adjust if you export differently

export async function GET() {
  const session = await getServerSession(authOptions as any);
  const userId = (session as any)?.user?.id; // ensure your session has user.id

  if (!userId) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const me = await prisma.user.findUnique({
    where: { id: Number(userId) },
    select: {
      id: true,
      name: true,
      email: true,
      type: true, // ADMIN | EMPLOYEE | CLIENT
      employee: {
        select: {
          id: true,
          role: { select: { id: true, name: true } },
          ledTeams: {
            select: {
              id: true,
              name: true,
              _count: { select: { members: true } },
            },
            orderBy: { name: "asc" },
          },
        },
      },
    },
  });

  if (!me) {
    return NextResponse.json(
      { ok: false, error: "Not found" },
      { status: 404 }
    );
  }

  const isTeamLead = !!me.employee && me.employee.ledTeams.length > 0;

  return NextResponse.json({
    ok: true,
    data: {
      id: me.id,
      name: me.name,
      email: me.email,
      type: me.type,
      employeeId: me.employee?.id ?? null,
      role: me.employee?.role?.name ?? null,
      isTeamLead,
      ledTeams:
        me.employee?.ledTeams.map((t) => ({
          id: t.id,
          name: t.name,
          membersCount: t._count.members,
        })) ?? [],
    },
  });
}
