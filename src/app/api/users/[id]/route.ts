// app/api/users/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withPermission } from "@/lib/withPermission";

type UserTypeSlug = "ADMIN" | "EMPLOYEE" | "CLIENT";

// base include without skills (opt-in via ?includeSkills=1)
const includeBlockBase = {
  // `type` is now an enum field on User (not a relation)
  employee: { include: { role: true, rank: true } },
} as const;

// ───────────────────────── GET /api/users/[id] ────────────────────────────────
// Supports ?includeSkills=1 to include employee.skills{ skill, proficiency }
async function getUser(req: NextRequest, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!id) return NextResponse.json({ ok: false, error: "Invalid id" }, { status: 400 });

  try {
    const { searchParams } = new URL(req.url);
    const includeSkills = searchParams.get("includeSkills");

    const includeBlock = includeSkills
      ? {
          employee: {
            include: {
              role: true,
              rank: true,
              skills: {
                include: {
                  skill: { select: { id: true, name: true } },
                  proficiency: { select: { id: true, name: true, level: true } },
                },
              },
            },
          },
        }
      : includeBlockBase;

    const user = await prisma.user.findUnique({
      where: { id },
      include: includeBlock,
    });

    if (!user) {
      return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, data: user });
  } catch (e) {
    console.error("GET /api/users/[id] error:", e);
    return NextResponse.json({ ok: false, error: "Failed to load user" }, { status: 500 });
  }
}

export const GET = withPermission("users", "view", getUser);

// ───────────────────────── PATCH /api/users/[id] ──────────────────────────────
// Accepts:
// {
//   name?, email?, phone?, type?: "ADMIN"|"EMPLOYEE"|"CLIENT",
//   employee?: { roleId?: number|null, rankId?: number|null, skills?: [{skillId, proficiencyId}] }
// }
// Behavior:
// - If type changes, cleans up old relations (Employee) as needed.
// - If EMPLOYEE and employee.skills is provided, replaces employeeSkill rows (validates ids).
async function patchUser(req: NextRequest, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!id) return NextResponse.json({ ok: false, error: "Invalid id" }, { status: 400 });

  try {
    const body = await req.json();

    const {
      name,
      email,
      phone,
      type,
      employee,
    }: {
      name?: string;
      email?: string;
      phone?: string | null;
      type?: UserTypeSlug;
      employee?: {
        roleId?: number | null;
        rankId?: number | null;
        skills?: { skillId: number | string; proficiencyId: number | string }[];
      };
    } = body;

    const existing = await prisma.user.findUnique({
      where: { id },
      include: { employee: true },
    });
    if (!existing) return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });

    const currentType: UserTypeSlug = existing.type as UserTypeSlug;
    const nextType: UserTypeSlug = (type ?? currentType) as UserTypeSlug;

    // Normalize/validate skills NOW (for later use)
    const rawSkills = Array.isArray(employee?.skills) ? employee!.skills : [];
    const normalizedSkillPairs = rawSkills
      .map((s) => {
        const skillId = Number((s as any).skillId);
        const proficiencyId = Number((s as any).proficiencyId);
        if (Number.isFinite(skillId) && Number.isFinite(proficiencyId)) {
          return { skillId, proficiencyId };
        }
        return null;
      })
      .filter(Boolean) as { skillId: number; proficiencyId: number }[];

    // dedupe by skillId (last wins)
    const dedupedBySkillId = Object.values(
      normalizedSkillPairs.reduce<Record<number, { skillId: number; proficiencyId: number }>>(
        (acc, row) => {
          acc[row.skillId] = row;
          return acc;
        },
        {}
      )
    );

    const updated = await prisma.$transaction(async (tx) => {
      // 1) Update base user fields (type is enum on User)
      await tx.user.update({
        where: { id },
        data: {
          name: name ?? existing.name,
          email: (email ?? existing.email)?.toLowerCase(),
          phone: phone === undefined ? existing.phone : phone,
          ...(type ? { type: nextType } : {}),
        },
      });

      // 2) Handle type transitions (clean up relations)
      const switchingType = nextType !== currentType;
      if (switchingType) {
        // If moving away from EMPLOYEE, remove Employee + EmployeeSkill
        if (currentType === "EMPLOYEE" && existing.employee) {
          await tx.employeeSkill
            .deleteMany({ where: { employeeId: existing.employee.id } })
            .catch(() => {});
          await tx.employee.delete({ where: { id: existing.employee.id } }).catch(() => {});
        }
      }

      // 3) Branches for EMPLOYEE-specific updates
      if (nextType === "EMPLOYEE") {
        const roleIdToUse =
          employee?.roleId !== undefined && employee?.roleId !== null
            ? Number(employee.roleId)
            : existing.employee?.roleId ?? null;

        if (!roleIdToUse) {
          throw new Error("Employee roleId is required for EMPLOYEE users");
        }

        let employeeId: number;

        if (switchingType || !existing.employee) {
          const created = await tx.employee.create({
            data: {
              userId: id,
              roleId: Number(roleIdToUse),
              rankId:
                employee?.rankId !== undefined
                  ? employee.rankId
                    ? Number(employee.rankId)
                    : null
                  : null,
            },
            select: { id: true },
          });
          employeeId = created.id;
        } else {
          const updatedEmp = await tx.employee.update({
            where: { id: existing.employee.id },
            data: {
              roleId: Number(roleIdToUse),
              rankId:
                employee?.rankId !== undefined
                  ? employee.rankId
                    ? Number(employee.rankId)
                    : existing.employee.rankId
                  : existing.employee.rankId,
            },
            select: { id: true },
          });
          employeeId = updatedEmp.id;
        }

        // If skills array provided, REPLACE employeeSkill rows
        if (Array.isArray(employee?.skills)) {
          // Validate posted IDs exist
          for (const pair of dedupedBySkillId) {
            const [skill, prof] = await Promise.all([
              tx.skill.findUnique({ where: { id: pair.skillId } }),
              tx.proficiency.findUnique({ where: { id: pair.proficiencyId } }),
            ]);
            if (!skill) throw new Error(`SKILL_NOT_FOUND:${pair.skillId}`);
            if (!prof) throw new Error(`PROFICIENCY_NOT_FOUND:${pair.proficiencyId}`);
          }

          await tx.employeeSkill.deleteMany({ where: { employeeId } });
          if (dedupedBySkillId.length) {
            await tx.employeeSkill.createMany({
              data: dedupedBySkillId.map((s) => ({
                employeeId,
                skillId: s.skillId,
                proficiencyId: s.proficiencyId,
              })),
            });
          }
        }
      }

      // Return fresh user (include skills to support re-render if needed)
      return tx.user.findUnique({
        where: { id },
        include: {
          employee: {
            include: {
              role: true,
              rank: true,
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

    return NextResponse.json({ ok: true, data: updated });
  } catch (e: any) {
    console.error("PATCH /api/users/[id] error:", e);
    if (typeof e?.message === "string") {
      if (e.message.startsWith("SKILL_NOT_FOUND:")) {
        return NextResponse.json(
          { ok: false, error: `Skill not found for id ${e.message.split(":")[1]}` },
          { status: 400 }
        );
      }
      if (e.message.startsWith("PROFICIENCY_NOT_FOUND:")) {
        return NextResponse.json(
          { ok: false, error: `Proficiency not found for id ${e.message.split(":")[1]}` },
          { status: 400 }
        );
      }
    }
    const msg =
      e?.code === "P2002"
        ? "Email already exists"
        : (typeof e?.message === "string" && e.message) || "Failed to update user";
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}

export const PATCH = withPermission("users", "update", patchUser);

// ───────────────────────── DELETE /api/users/[id] ─────────────────────────────
async function deleteUser(_req: NextRequest, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!id) return NextResponse.json({ ok: false, error: "Invalid id" }, { status: 400 });

  try {
    const existing = await prisma.user.findUnique({
      where: { id },
      include: { employee: true },
    });
    if (!existing) return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });

    await prisma.$transaction(async (tx) => {
      if (existing.employee) {
        await tx.employeeSkill
          .deleteMany({ where: { employeeId: existing.employee.id } })
          .catch(() => {});
        await tx.employee.delete({ where: { id: existing.employee.id } }).catch(() => {});
      }
      await tx.user.delete({ where: { id } });
    });

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("DELETE /api/users/[id] error:", e);
    return NextResponse.json({ ok: false, error: "Failed to delete user" }, { status: 400 });
  }
}

export const DELETE = withPermission("users", "delete", deleteUser);
