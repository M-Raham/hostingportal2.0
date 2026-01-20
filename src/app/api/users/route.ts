// app/api/users/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { withPermission } from "@/lib/withPermission";

function bad(msg: string, status = 400) {
  return NextResponse.json({ ok: false, error: msg }, { status });
}

/* ---------- base select for user ---------- */
const baseUserSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  createdAt: true,
  type: true, // enum: ADMIN | EMPLOYEE | CLIENT
} as const;

/* ---------- restrict non-clients ---------- */
const nonClientWhere = { type: { not: "CLIENT" } } as const;

// ────────────────────────────────────────────────
// GET /api/users
// ────────────────────────────────────────────────
async function listUsers(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const includeRelations = !!searchParams.get("includeRelations");

    const baseQuery = {
      where: nonClientWhere,
      orderBy: { createdAt: "desc" },
    } as const;

    if (includeRelations) {
      const users = await prisma.user.findMany({
        ...baseQuery,
        select: {
          ...baseUserSelect,
          employee: {
            include: {
              role: { select: { id: true, name: true } },
              rank: { select: { id: true, name: true } },
              skills: {
                include: {
                  skill: { select: { id: true, name: true } },
                  proficiency: { select: { id: true, name: true, level: true } },
                },
              },
            },
          },
        },
      });
      return NextResponse.json({ ok: true, data: users });
    }

    const users = await prisma.user.findMany({
      ...baseQuery,
      select: baseUserSelect,
    });

    return NextResponse.json({ ok: true, data: users });
  } catch (e: any) {
    console.error("GET /api/users error:", e);
    return NextResponse.json(
      { ok: false, error: "Failed to load users" },
      { status: 500 }
    );
  }
}

export const GET = withPermission("users", "view", listUsers);

// ────────────────────────────────────────────────
// POST /api/users (creates an EMPLOYEE user)
// ────────────────────────────────────────────────
async function createUser(req: NextRequest) {
  let body: any = {};
  try {
    body = await req.json();

    const { name, email, phone, password, employee } = body || {};
    if (!name?.trim() || !email?.trim() || !password?.trim()) {
      return bad("Missing required fields: name, email, password");
    }

    const normalizedEmail = String(email).toLowerCase();

    const roleIdNum =
      employee?.roleId !== undefined &&
      employee?.roleId !== null &&
      employee?.roleId !== ""
        ? Number(employee.roleId)
        : undefined;

    if (!roleIdNum || !Number.isFinite(roleIdNum)) {
      return bad("Employee roleId is required and must be a number");
    }

    const rankRaw =
      employee &&
      ("rankId" in employee
        ? employee.rankId
        : "rank" in employee
        ? employee.rank
        : undefined);
    const rankIdNum =
      rankRaw !== undefined &&
      rankRaw !== null &&
      rankRaw !== "" &&
      Number.isFinite(Number(rankRaw))
        ? Number(rankRaw)
        : null;

    const rawSkills = Array.isArray(employee?.skills) ? employee.skills : [];
    const normalizedSkillPairs = rawSkills
      .map((s: any) => {
        const skillId = Number(s.skillId);
        const proficiencyId = Number(s.proficiencyId);
        if (Number.isFinite(skillId) && Number.isFinite(proficiencyId)) {
          return { skillId, proficiencyId };
        }
        return null;
      })
      .filter(Boolean) as { skillId: number; proficiencyId: number }[];

    const dedupedBySkillId = Object.values(
      normalizedSkillPairs.reduce<
        Record<number, { skillId: number; proficiencyId: number }>
      >((acc, row) => {
        acc[row.skillId] = row;
        return acc;
      }, {})
    );

    const hashed = await bcrypt.hash(password, 10);

    const created = await prisma.$transaction(async (tx) => {
      // Create the user (type = EMPLOYEE)
      const user = await tx.user.create({
        data: {
          name: String(name),
          email: normalizedEmail,
          phone: phone || null,
          password: hashed,
          type: "EMPLOYEE", // enum field
        },
        select: { id: true },
      });

      let validRankId: number | undefined = undefined;
      if (rankIdNum !== null) {
        const rankExists = await tx.rank.findUnique({ where: { id: rankIdNum } });
        if (!rankExists) throw new Error(`RANK_NOT_FOUND:${rankIdNum}`);
        validRankId = rankIdNum;
      }

      const emp = await tx.employee.create({
        data: { userId: user.id, roleId: roleIdNum, rankId: validRankId },
        select: { id: true },
      });

      for (const pair of dedupedBySkillId) {
        const [skill, prof] = await Promise.all([
          tx.skill.findUnique({ where: { id: pair.skillId } }),
          tx.proficiency.findUnique({ where: { id: pair.proficiencyId } }),
        ]);
        if (!skill) throw new Error(`SKILL_NOT_FOUND:${pair.skillId}`);
        if (!prof) throw new Error(`PROFICIENCY_NOT_FOUND:${pair.proficiencyId}`);
      }

      if (dedupedBySkillId.length) {
        await tx.employeeSkill.createMany({
          data: dedupedBySkillId.map((s) => ({
            employeeId: emp.id,
            skillId: s.skillId,
            proficiencyId: s.proficiencyId,
          })),
          skipDuplicates: true,
        });
      }

      return tx.user.findUnique({
        where: { id: user.id },
        select: {
          ...baseUserSelect,
          employee: {
            include: {
              role: { select: { id: true, name: true } },
              rank: { select: { id: true, name: true } },
              skills: {
                include: {
                  skill: { select: { id: true, name: true } },
                  proficiency: { select: { id: true, name: true, level: true } },
                },
              },
            },
          },
        },
      });
    });

    return NextResponse.json({ ok: true, data: created }, { status: 201 });
  } catch (e: any) {
    console.error("POST /api/users error:", e);
    console.error("Request body was:", body);

    if (typeof e?.message === "string") {
      if (e.message.startsWith("RANK_NOT_FOUND:")) {
        return bad(`Rank not found for id ${e.message.split(":")[1]}`, 400);
      }
      if (e.message.startsWith("SKILL_NOT_FOUND:")) {
        return bad(`Skill not found for id ${e.message.split(":")[1]}`, 400);
      }
      if (e.message.startsWith("PROFICIENCY_NOT_FOUND:")) {
        return bad(`Proficiency not found for id ${e.message.split(":")[1]}`, 400);
      }
    }

    const msg =
      e?.code === "P2002"
        ? "Email already exists"
        : typeof e?.message === "string"
        ? e.message
        : "Failed to create user";
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}

export const POST = withPermission("users", "create", createUser);
