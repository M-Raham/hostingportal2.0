"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { useSearchParams, useRouter } from "next/navigation";
import { toast } from "sonner";

const fetcher = (url: string) => fetch(url, { cache: "no-store" }).then((r) => r.json());
const BRAND = "#3354A5";

type TeamMini = { id: number; name: string; isLead?: boolean };
type UserRow = {
  id: number;
  name: string;
  email: string;
  type: string; // "EMPLOYEE" etc.
  employee?: {
    id: number;
    role?: { id: number; name: string } | null;
    rank?: { id: number; name: string } | null; // <-- rank to show in table
    skills?: {
      skill: { id: number; name: string };
      proficiency: { id: number; name: string; level: number } | null;
    }[];
    teams?: TeamMini[];
    teamCount?: number;
  } | null;
};

export default function CreateTeamPage() {
  const router = useRouter();
  const params = useSearchParams();
  const editingId = params.get("id"); // if present -> edit existing team

  const [teamId, setTeamId] = useState<number | null>(null);
  const [teamName, setTeamName] = useState<string>("");

  // --- Popover state (fixed-position) ---
  const [menuForUserId, setMenuForUserId] = useState<number | null>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);
  const [menuPlacement, setMenuPlacement] = useState<"bottom" | "top">("bottom");
  const lastAnchorRect = useRef<DOMRect | null>(null); // to recompute on scroll/resize

  // Close on outside click
  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (menuForUserId === null) return;
      const el = document.getElementById("employee-actions-menu");
      if (el && el.contains(e.target as Node)) return;
      setMenuForUserId(null);
      setMenuPos(null);
    }
    function onScrollOrResize() {
      if (menuForUserId === null || !lastAnchorRect.current) return;
      positionFromRect(lastAnchorRect.current);
    }
    if (menuForUserId !== null) {
      document.addEventListener("mousedown", onDocClick);
      window.addEventListener("scroll", onScrollOrResize, true);
      window.addEventListener("resize", onScrollOrResize);
    }
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [menuForUserId]);

  function positionFromRect(rect: DOMRect) {
    const MENU_W = 192;
    const MENU_H = 120;
    const GAP = 8;

    const spaceBelow = window.innerHeight - rect.bottom;
    const shouldFlip = spaceBelow < MENU_H + GAP;

    const left = Math.max(8, Math.min(rect.right - MENU_W, window.innerWidth - MENU_W - 8));
    const top = shouldFlip ? rect.top - GAP - MENU_H : rect.bottom + GAP;

    setMenuPlacement(shouldFlip ? "top" : "bottom");
    setMenuPos({ top, left });
  }

  function openMenuAtButton(e: React.MouseEvent<HTMLButtonElement>, userId: number) {
    const rect = e.currentTarget.getBoundingClientRect();
    lastAnchorRect.current = rect;
    positionFromRect(rect);
    setMenuForUserId(userId);
  }

  // Load existing when editing
  useEffect(() => {
    if (!editingId) return;
    (async () => {
      try {
        const res = await fetch(`/api/teams`, { cache: "no-store" });
        const json = await res.json();
        if (json?.ok) {
          const t = json.data.find((x: any) => x.id === Number(editingId));
          if (t) {
            setTeamId(t.id);
            setTeamName(t.name);
          }
        }
      } catch {
        /* noop */
      }
    })();
  }, [editingId]);

  // Ask for relations + skills + team badges/counts (also includes rank/role)
  const { data: usersRes, error } = useSWR<{ ok: boolean; data: UserRow[] }>(
    "/api/users?includeRelations=1&includeTeams=1&includeTeamCounts=1",
    fetcher
  );

  const employees = useMemo(
    () => (usersRes?.data || []).filter((u) => u.type === "EMPLOYEE" && u.employee?.id),
    [usersRes]
  );

  const onSaveTeam = async () => {
    try {
      if (!teamName.trim()) {
        toast.error("Team name is required");
        return;
      }
      if (teamId) {
        const res = await fetch(`/api/teams/${teamId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: teamName }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Failed");
        toast.success("Team updated");
      } else {
        const res = await fetch(`/api/teams`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: teamName }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Failed");
        setTeamId(json.data.id);
        toast.success("Team created");
      }
    } catch (e: any) {
      toast.error(e?.message || "Failed to save team");
    }
  };

  const ensureTeamCreated = () => {
    if (!teamId) {
      toast.error("Create / save the team first");
      return false;
    }
    return true;
  };

  const assignLead = async (employeeId: number) => {
    if (!ensureTeamCreated()) return;
    try {
      const res = await fetch(`/api/teams/${teamId}/lead`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed");
      toast.success("Team lead assigned");
      setMenuForUserId(null);
      setMenuPos(null);
    } catch (e: any) {
      toast.error(e?.message || "Failed to assign team lead");
    }
  };

  const assignMembers = async (employeeId: number) => {
    if (!ensureTeamCreated()) return;
    try {
      const res = await fetch(`/api/teams/${teamId}/members`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeIds: [employeeId] }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed");
      toast.success("Member assigned");
      setMenuForUserId(null);
      setMenuPos(null);
    } catch (e: any) {
      toast.error(e?.message || "Failed to assign members");
    }
  };

  const renderSkillBadges = (u: UserRow) => {
    const skills = u.employee?.skills || [];
    if (!skills.length) return <span className="text-neutral-500">—</span>;
    return (
      <div className="flex flex-wrap gap-1.5">
        {skills.map((s) => (
          <span
            key={`${u.id}-${s.skill.id}`}
            className="inline-flex items-center gap-1 rounded-full bg-gray-100 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 px-2 py-0.5 text-xs text-gray-700 dark:text-gray-200"
            title={s.proficiency ? `${s.skill.name} (${s.proficiency.name})` : s.skill.name}
          >
            {s.skill.name}
            {s.proficiency ? <span className="text-neutral-500">· {s.proficiency.name}</span> : null}
          </span>
        ))}
      </div>
    );
  };

  const renderTeamBadges = (u: UserRow) => {
    const teams = u.employee?.teams || [];
    const count = u.employee?.teamCount;
    if (teams.length) {
      return (
        <div className="flex flex-wrap gap-1.5">
          {teams.map((t) => (
            <span
              key={`${u.id}-t-${t.id}`}
              className="inline-flex items-center gap-1 rounded-full bg-gray-100 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 px-2 py-0.5 text-xs text-gray-700 dark:text-gray-200"
              title={t.name}
            >
              {t.name}
              {t.isLead ? <span className="text-neutral-500">· Lead</span> : null}
            </span>
          ))}
        </div>
      );
    }
    return typeof count === "number" ? <span>{count}</span> : <span className="text-neutral-500">—</span>;
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between" style={{ ["--brand" as any]: BRAND }}>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">
            {teamId ? "Edit Team" : "Create Team"}
          </h1>
          <p className="mt-0.5 text-sm text-gray-500">Create the team, then assign a lead or members.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.push("/teams")}
            className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand]"
          >
            Back
          </button>
          <button
            onClick={onSaveTeam}
            className="rounded-md bg-black cursor-pointer px-3 py-2 text-sm font-medium text-white hover:opacity-90 focus:outline-none"
          >
            {teamId ? "Save" : "Create"}
          </button>
        </div>
      </div>

      {/* Team Info card */}
      <div className="rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
        <div className="border-b border-gray-200 dark:border-neutral-800 px-4 py-3">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Team Info</h2>
        </div>
        <div className="space-y-3 p-4" style={{ ["--brand" as any]: BRAND }}>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-200">Team name</label>
          <input
            type="text"
            placeholder="e.g., Growth Squad A"
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            className="w-full rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-neutral-900"
          />
        </div>
      </div>

      {/* Employees card */}
      <div className="rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
        <div className="border-b border-gray-200 dark:border-neutral-800 px-4 py-3">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Employees</h2>
        </div>
        <div className="p-4">
          {error && <div className="text-red-600 dark:text-red-400">Failed to load users</div>}
          <div className="overflow-x-auto">
            <table className="min-w-[960px] w-full text-sm">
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
                {(employees || []).map((u, i) => (
                  <tr
                    key={u.id}
                    className={`transition-colors hover:bg-gray-100/70 dark:hover:bg-neutral-800 ${
                      i % 2 ? "bg-gray-50 dark:bg-neutral-900/60" : "bg-white dark:bg-neutral-900"
                    }`}
                  >
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{i + 1}</td>
                    <td className="px-4 py-3 text-gray-900 dark:text-gray-100">{u.name}</td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{u.email}</td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">
                      {u.employee?.role?.name || "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">
                      {u.employee?.rank?.name || "—"}
                    </td>
                    <td className="px-4 py-3">{renderSkillBadges(u)}</td>
                    <td className="px-4 py-3">{renderTeamBadges(u)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end">
                        <button
                          onClick={(e) => openMenuAtButton(e, u.id)}
                          className="rounded-md px-2 py-1 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                          style={{ ["--brand" as any]: BRAND }}
                          aria-expanded={menuForUserId === u.id}
                          aria-haspopup="menu"
                        >
                          •••
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {(!employees || employees.length === 0) && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-gray-500">
                      {usersRes ? "No employees" : "Loading employees..."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="pt-2 text-xs text-neutral-500">
            Tip: Save the team first, then assign a lead or members.
          </div>
        </div>
      </div>

      {/* Fixed-position popover menu (portal-style) */}
      {menuForUserId !== null && menuPos && (
        <div
          id="employee-actions-menu"
          role="menu"
          className="fixed z-50 w-48 rounded-md border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-1 shadow-lg"
          style={{ top: menuPos.top, left: menuPos.left }}
        >
          <button
            className="w-full rounded px-2 py-1 text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-neutral-800"
            onClick={() => assignLead((employees!.find(e => e.id === menuForUserId)!.employee)!.id)}
          >
            Assign team lead
          </button>
          <div className="my-1 h-px bg-gray-200 dark:bg-neutral-800" />
          <button
            className="w-full rounded px-2 py-1 text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-neutral-800"
            onClick={() => assignMembers((employees!.find(e => e.id === menuForUserId)!.employee)!.id)}
          >
            Assign team member
          </button>
        </div>
      )}
    </div>
  );
}
