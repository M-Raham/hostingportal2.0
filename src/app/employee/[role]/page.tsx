// src/app/employee/[role]/page.tsx
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";

function slugifyRole(name?: string | null) {
  return (
    (name ?? "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "employee"
  );
}

export default async function EmployeeRolePage({ params }: { params: { role: string } }) {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");

  const u = session.user as any;
  if (u.type !== "EMPLOYEE") {
    if (u.type === "ADMIN") redirect("/dashboard");
    if (u.type === "CLIENT") redirect("/client");
    redirect("/login");
  }

  const mySlug = slugifyRole(u.roleName);
  if (params.role !== mySlug) return notFound();

  // Fetch team-lead info server-side (no client fetch needed)
  // Make sure your session includes user.id (number/string convertible to number)
  const userId = Number(u.id);
  const me = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      employee: {
        select: {
          id: true,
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

  const ledTeams = me?.employee?.ledTeams ?? [];
  const isTeamLead = ledTeams.length > 0;

  return (
    <div className="space-y-6 p-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">{u.roleName || "Portal"} Portal</h1>
        <p className="text-gray-600">
          Welcome {u.name}! This is your {mySlug.toUpperCase()} dashboard.
        </p>
      </div>

      {isTeamLead && (
        <div className="rounded-lg border bg-white">
          <div className="border-b px-4 py-3">
            <h2 className="text-base font-semibold">You’re a Team Lead</h2>
            <p className="text-xs text-neutral-500">
              Quick access to the team(s) you lead.
            </p>
          </div>
          <div className="p-4">
            {ledTeams.length === 1 ? (
              <div className="text-sm">
                You are team lead for{" "}
                <a
                  href={`/teams/${ledTeams[0].id}`}
                  className="font-medium underline underline-offset-2"
                >
                  {ledTeams[0].name}
                </a>{" "}
                ({ledTeams[0]._count.members} members).
              </div>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {ledTeams.map((t) => (
                  <li key={t.id}>
                    <a
                      href={`/teams/${t.id}`}
                      className="flex items-center justify-between rounded-md border p-3 text-sm hover:bg-neutral-50"
                    >
                      <span className="font-medium">{t.name}</span>
                      <span className="text-xs text-neutral-500">
                        {t._count.members} members
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Place the rest of the employee dashboard widgets below... */}
    </div>
  );
}
