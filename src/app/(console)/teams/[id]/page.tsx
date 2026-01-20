"use client";

import useSWR from "swr";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Trash } from "lucide-react";
import { toast } from "sonner";

type SkillRow = {
  id: number;
  name: string;
  proficiency: string | null;
  proficiencyLevel: number | null;
};
type TeamMini = { id: number; name: string; isLead?: boolean };

type MemberRow = {
  employeeId: number;
  userId: number;
  name: string;
  email: string;
  role: string | null;
  rank?: string | null;
  skills: SkillRow[];
  teamCount?: number;
  teams?: TeamMini[];
};

type TeamLead = {
  employeeId: number;
  userId: number;
  name: string;
  email: string;
  role?: string | null;
  rank?: string | null;
  skills?: SkillRow[];
  teamCount?: number;
  teams?: TeamMini[];
} | null;

type TeamDetail = {
  id: number;
  name: string;
  membersCount: number;
  teamLead: TeamLead;
  members: MemberRow[];
  others?: Array<{
    employeeId: number;
    userId: number;
    name: string;
    email: string;
    role: string | null;
    rank?: string | null;
    skills?: SkillRow[];
    teamCount?: number;
    teams?: TeamMini[];
  }>;
};

type ApiTeam = { ok: boolean; data: TeamDetail };

type UserRow = {
  id: number;
  name: string;
  email: string;
  type: string;
  employee?: {
    id: number;
    role?: { id: number; name: string } | null;
    rank?: { id: number; name: string } | null;
    skills?: {
      skill: { id: number; name: string };
      proficiency: { id: number; name: string; level: number } | null;
    }[];
  } | null;
};

const BRAND = "#3354A5";
const fetcher = (url: string) => fetch(url, { cache: "no-store" }).then((r) => r.json());

export default function TeamDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const teamId = Number(params.id);

  // Team with extras
  const { data: teamRes, error: teamErr, mutate: mutateTeam } = useSWR<ApiTeam>(
    Number.isFinite(teamId)
      ? `/api/teams/${teamId}?includeOthers=1&includeTeamCounts=1&includeTeams=1`
      : null,
    fetcher
  );

  // Users (fallback for role/rank)
  const { data: usersRes, error: usersErr } = useSWR<{ ok: boolean; data: UserRow[] }>(
    "/api/users?includeRelations=1",
    fetcher
  );

  const team = teamRes?.data;
  const leadEmployeeId = team?.teamLead?.employeeId ?? null;

  // maps
  const userTypeByUserId = useMemo(() => {
    const map = new Map<number, string>();
    (usersRes?.data || []).forEach((u) => map.set(u.id, u.type));
    return map;
  }, [usersRes]);

  const userRankByUserId = useMemo(() => {
    const map = new Map<number, string | undefined>();
    (usersRes?.data || []).forEach((u) => map.set(u.id, u.employee?.rank?.name ?? undefined));
    return map;
  }, [usersRes]);

  const rankFor = (userId?: number, directRank?: string | null) =>
    directRank ?? (userId ? userRankByUserId.get(userId) ?? "—" : "—");

  const memberEmployeeIds = useMemo(
    () => new Set((team?.members || []).map((m) => m.employeeId)),
    [team]
  );

  // Ensure lead appears in members list
  const membersWithLead: MemberRow[] = useMemo(() => {
    const members = team?.members || [];
    if (!leadEmployeeId) return members;
    if (members.some((m) => m.employeeId === leadEmployeeId)) return members;

    if (team?.teamLead) {
      const synthetic: MemberRow = {
        employeeId: team.teamLead.employeeId,
        userId: team.teamLead.userId,
        name: team.teamLead.name,
        email: team.teamLead.email,
        role: team.teamLead.role ?? null,
        rank: team.teamLead.rank ?? null,
        skills: team.teamLead.skills ?? [],
        teamCount: team.teamLead.teamCount,
        teams: team.teamLead.teams,
      };
      return [synthetic, ...members];
    }
    return members;
  }, [team, leadEmployeeId]);

  // Other employees
  const otherEmployees = useMemo(() => {
    const notAdmin = (userId: number | undefined) => {
      if (!userId) return true;
      return userTypeByUserId.get(userId) !== "ADMIN";
    };

    if (team?.others && Array.isArray(team.others)) {
      return team.others
        .filter((o) => o.employeeId !== leadEmployeeId)
        .filter((o) => !memberEmployeeIds.has(o.employeeId))
        .filter((o) => notAdmin(o.userId))
        .map((o) => ({
          employeeId: o.employeeId,
          userId: o.userId,
          name: o.name,
          email: o.email,
          role: o.role ?? null,
          rank: o.rank ?? null,
          skills:
            o.skills?.map((s) => ({
              id: s.id,
              name: s.name,
              proficiency: s.proficiency ?? null,
              proficiencyLevel: s.proficiencyLevel ?? null,
            })) ?? [],
          teamCount: o.teamCount,
          teams: o.teams,
        }));
    }

    // Fallback from users
    const all = (usersRes?.data || []).filter(
      (u) =>
        u.type === "EMPLOYEE" &&
        u.employee?.id &&
        u.employee.id !== leadEmployeeId &&
        !memberEmployeeIds.has(u.employee.id) &&
        userTypeByUserId.get(u.id) !== "ADMIN"
    );
    return all.map((u) => ({
      employeeId: u.employee!.id,
      userId: u.id,
      name: u.name,
      email: u.email,
      role: u.employee?.role?.name ?? null,
      rank: u.employee?.rank?.name ?? null,
      skills:
        u.employee?.skills?.map((es) => ({
          id: es.skill.id,
          name: es.skill.name,
          proficiency: es.proficiency?.name ?? null,
          proficiencyLevel: es.proficiency?.level ?? null,
        })) ?? [],
      teamCount: undefined,
      teams: undefined,
    }));
  }, [team, usersRes, memberEmployeeIds, leadEmployeeId, userTypeByUserId]);

  // Edit team name
  const [newName, setNewName] = useState("");
  useEffect(() => setNewName(team?.name || ""), [team?.name]);

  const saveName = async () => {
    if (!newName.trim()) return toast.error("Team name is required");
    try {
      const res = await fetch(`/api/teams/${teamId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to update team");
      toast.success("Team name updated");
      mutateTeam();
    } catch (e: any) {
      toast.error(e.message || "Failed to update team");
    }
  };

  // Membership helpers
  const setMembers = async (employeeIds: number[]) => {
    const res = await fetch(`/api/teams/${teamId}/members`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employeeIds }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json?.error || "Failed to update members");
  };

  const addMember = async (employeeId: number) => {
    try {
      const current = team?.members?.map((m) => m.employeeId) || [];
      const next = Array.from(new Set([...current, employeeId]));
      await setMembers(next);
      toast.success("Member added");
      mutateTeam();
    } catch (e: any) {
      toast.error(e.message || "Failed to add member");
    }
  };

  const removeMember = async (employeeId: number) => {
    try {
      const current = team?.members?.map((m) => m.employeeId) || [];
      const next = current.filter((id) => id !== employeeId);
      await setMembers(next);
      toast.success("Member removed");
      mutateTeam();
    } catch (e: any) {
      toast.error(e.message || "Failed to remove member");
    }
  };

  const makeLead = async (employeeId: number) => {
    try {
      const res = await fetch(`/api/teams/${teamId}/lead`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to assign team lead");
      toast.success("Team lead set");
      mutateTeam();
    } catch (e: any) {
      toast.error(e.message || "Failed to set lead");
    }
  };

  if (!Number.isFinite(teamId)) return <div className="p-6">Invalid team id</div>;
  if (teamErr) return <div className="p-6">Failed to load team</div>;

  const renderTeamBadges = (teams?: TeamMini[], fallbackCount?: number) => {
    if (teams && teams.length) {
      return (
        <div className="flex flex-wrap gap-1.5">
          {teams.map((t) => (
            <span
              key={t.id}
              className="inline-flex items-center gap-1 rounded-full bg-gray-100 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 px-2 py-0.5 text-xs text-gray-700 dark:text-gray-200 whitespace-nowrap"
              title={t.name}
            >
              {t.name}
              {t.isLead ? <span className="text-neutral-500">· Lead</span> : null}
            </span>
          ))}
        </div>
      );
    }
    return fallbackCount != null ? <span>{fallbackCount}</span> : <span className="text-neutral-500">—</span>;
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between" style={{ ["--brand" as any]: BRAND }}>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">Team</h1>
          <p className="text-sm text-gray-500">Manage members, lead, and view skills.</p>
        </div>
        <button
          onClick={() => router.push("/teams")}
          className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand]"
        >
          Back
        </button>
      </div>

      {/* Team Info */}
      <div className="rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
        <div className="border-b border-gray-200 dark:border-neutral-800 px-4 py-3">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Team Info</h2>
        </div>
        <div className="p-4 space-y-3" style={{ ["--brand" as any]: BRAND }}>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-200">Team name</label>
          <input
            className="w-full rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-neutral-900"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <div className="text-sm">
            <span className="text-gray-600 dark:text-gray-300">Team lead: </span>
            <span className="font-medium text-gray-900 dark:text-white">{team?.teamLead?.name || "—"}</span>
          </div>
          <div>
            <button
              onClick={saveName}
              className="rounded-md bg-black px-3 py-2 text-sm font-medium text-white hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand]"
            >
              Save
            </button>
          </div>
        </div>
      </div>

      {/* Table A: Current members */}
      <div className="rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
        <div className="border-b border-gray-200 dark:border-neutral-800 px-4 py-3">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">
            Team Members <span className="text-gray-500">({team?.membersCount ?? membersWithLead.length ?? 0})</span>
          </h2>
        </div>
        <div className="p-0 overflow-x-auto">
          <table className="min-w-[980px] w-full text-sm">
            <thead className="sticky top-0 z-10 bg-gray-50 dark:bg-neutral-800/60 border-b border-gray-200 dark:border-neutral-800 text-gray-700 dark:text-gray-300">
              <tr>
                <th className="w-16 px-4 py-3 text-left font-medium">No.</th>
                <th className="px-4 py-3 text-left font-medium">Name</th>
                <th className="px-4 py-3 text-left font-medium">Email</th>
                <th className="px-4 py-3 text-left font-medium">Role</th>
                <th className="px-4 py-3 text-left font-medium">Rank</th>
                <th className="px-4 py-3 text-left font-medium">Skills</th>
                <th className="px-4 py-3 text-left font-medium">Teams</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-neutral-800">
              {(membersWithLead || []).map((m, i) => {
                const isLead = leadEmployeeId === m.employeeId;
                const rankName = rankFor(m.userId, m.rank);
                return (
                  <tr
                    key={`${m.employeeId}-${m.userId}`}
                    className={`align-top transition-colors hover:bg-gray-100/70 dark:hover:bg-neutral-800 ${
                      i % 2 ? "bg-gray-50 dark:bg-neutral-900/60" : "bg-white dark:bg-neutral-900"
                    }`}
                  >
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{i + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 text-gray-900 dark:text-gray-100">
                        <span>{m.name}</span>
                        {isLead && (
                          <span className="rounded-full bg-gray-100 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 px-2 py-0.5 text-[10px] uppercase tracking-wide text-gray-700 dark:text-gray-200 whitespace-nowrap">
                            Lead
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{m.email}</td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{m.role || "—"}</td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{rankName}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {m.skills?.length ? (
                          m.skills.map((s) => (
                            <span
                              key={`${m.employeeId}-${s.id}`}
                              className="inline-flex items-center gap-1 rounded-full bg-gray-100 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 px-2 py-0.5 text-xs text-gray-700 dark:text-gray-200"
                              title={s.proficiency ? `${s.name} (${s.proficiency})` : s.name}
                            >
                              {s.name}
                              {s.proficiency ? <span className="text-neutral-500">· {s.proficiency}</span> : null}
                            </span>
                          ))
                        ) : (
                          <span className="text-neutral-500">—</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">{renderTeamBadges(m.teams, m.teamCount)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2 items-center">
                        <button
                          onClick={() => makeLead(m.employeeId)}
                          className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2.5 py-1 text-xs text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand] whitespace-nowrap"
                          style={{ ["--brand" as any]: BRAND }}
                          disabled={isLead}
                          title="Make team lead"
                        >
                          Make Lead
                        </button>
                        <button
                          onClick={() => removeMember(m.employeeId)}
                          className="cursor-pointer"
                          title="Remove from team"
                        >
                          <Trash className="w-5 h-5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {(!membersWithLead || membersWithLead.length === 0) && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500">
                    No members yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Table B: Other employees */}
      <div className="rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
        <div className="border-b border-gray-200 dark:border-neutral-800 px-4 py-3">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Other Employees</h2>
          <p className="px-0 pt-1 text-xs text-gray-500">Employees not currently in this team. Click “Add” to include.</p>
        </div>
        <div className="p-0 overflow-x-auto">
          {usersErr && <div className="p-4 text-red-600 dark:text-red-400">Failed to load employees</div>}
          <table className="min-w-[980px] w-full text-sm">
            <thead className="sticky top-0 z-10 bg-gray-50 dark:bg-neutral-800/60 border-b border-gray-200 dark:border-neutral-800 text-gray-700 dark:text-gray-300">
              <tr>
                <th className="w-16 px-4 py-3 text-left font-medium">No.</th>
                <th className="px-4 py-3 text-left font-medium">Name</th>
                <th className="px-4 py-3 text-left font-medium">Email</th>
                <th className="px-4 py-3 text-left font-medium">Role</th>
                <th className="px-4 py-3 text-left font-medium">Rank</th>
                <th className="px-4 py-3 text-left font-medium">Skills</th>
                <th className="px-4 py-3 text-left font-medium">Teams</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-neutral-800">
              {(otherEmployees || []).map((u, i) => {
                const rankName = rankFor(u.userId, u.rank);
                return (
                  <tr
                    key={`${u.employeeId}-${u.userId}`}
                    className={`align-top transition-colors hover:bg-gray-100/70 dark:hover:bg-neutral-800 ${
                      i % 2 ? "bg-gray-50 dark:bg-neutral-900/60" : "bg-white dark:bg-neutral-900"
                    }`}
                  >
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{i + 1}</td>
                    <td className="px-4 py-3 text-gray-900 dark:text-gray-100">{u.name}</td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{u.email}</td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{u.role || "—"}</td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{rankName}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {u.skills && u.skills.length ? (
                          u.skills.map((s) => (
                            <span
                              key={`${u.employeeId}-${s.id}`}
                              className="inline-flex items-center gap-1 rounded-full bg-gray-100 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 px-2 py-0.5 text-xs text-gray-700 dark:text-gray-200"
                              title={s.proficiency ? `${s.name} (${s.proficiency})` : s.name}
                            >
                              {s.name}
                              {s.proficiency ? <span className="text-neutral-500">· {s.proficiency}</span> : null}
                            </span>
                          ))
                        ) : (
                          <span className="text-neutral-500">—</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">{renderTeamBadges(u.teams, u.teamCount)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end">
                        <button
                          onClick={() => addMember(u.employeeId)}
                          className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2.5 py-1 text-xs text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand] whitespace-nowrap"
                          style={{ ["--brand" as any]: BRAND }}
                          title="Add to team"
                        >
                          Add
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {(!otherEmployees || otherEmployees.length === 0) && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500">
                    Everyone’s already in this team (or no employees found).
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
