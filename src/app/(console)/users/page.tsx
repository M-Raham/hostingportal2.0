"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePermissions } from "@/lib/hooks/usePermissions";
import { toast } from "sonner";

type EmployeeSkill = {
  employeeId: number;
  skillId: number;
  proficiencyId: number;
  skill?: { id: number; name: string } | null;
  proficiency?: { id: number; name: string } | null;
};

type UserTypeEnum = "ADMIN" | "EMPLOYEE" | "CLIENT";

type User = {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  type: UserTypeEnum; // <-- enum on User (not a relation)
  createdAt: string;
  employee?: {
    id?: number;
    role?: { id: number; name: string } | null;
    rank?: { id: number; name: string } | null;
    skills?: EmployeeSkill[] | null;
  } | null;
};

const BRAND = "#3354A5";

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const { canCreate, canView, canUpdate, canDelete, loading: permsLoading } = usePermissions();

  async function loadUsers() {
    try {
      setLoading(true);
      const res = await fetch("/api/users?includeRelations=1", { cache: "no-store" });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || "Failed to load users");
      }
      const json = await res.json();
      if (json.ok) {
        // Backend already filters non-clients, but keep defensive filter here
        const filtered = (json.data as User[]).filter((u) => u.type !== "CLIENT");
        setUsers(filtered);
      } else {
        throw new Error(json?.error || "Failed to load users");
      }
    } catch (e: any) {
      toast.error(e?.message || "Failed to load users");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  const showCreateButton = !permsLoading && canCreate("users");
  const showActions = !permsLoading && (canUpdate("users") || canDelete("users"));

  // Columns: Name, Email, Phone, Role, Skill, Rank, (Actions?)
  const totalCols = useMemo(() => 6 + (showActions ? 1 : 0), [showActions]);

  async function confirmAndDelete(u: User) {
    const confirmId = toast(
      <div className="flex flex-col gap-3">
        <p className="text-sm text-gray-700">
          Delete user <strong>{u.name}</strong>?
        </p>
        <div className="flex gap-2">
          <button
            onClick={async () => {
              toast.dismiss(confirmId);
              const t = toast.loading(`Deleting "${u.name}"…`);
              try {
                const res = await fetch(`/api/users/${u.id}`, { method: "DELETE" });
                if (!res.ok) {
                  const j = await res.json().catch(() => ({}));
                  throw new Error(j?.error || "Failed to delete user");
                }
                toast.success(`Deleted "${u.name}"`);
                await loadUsers();
              } catch (e: any) {
                toast.error(e?.message || "Error deleting user");
              } finally {
                toast.dismiss(t);
              }
            }}
            className="rounded bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-700"
          >
            Delete
          </button>
          <button
            onClick={() => toast.dismiss(confirmId)}
            className="rounded bg-gray-200 px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-300"
          >
            Cancel
          </button>
        </div>
      </div>,
      { duration: Infinity }
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header row */}
      <div className="mb-0 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">
            Users
          </h1>
          <p className="mt-0.5 text-sm text-gray-500">Manage all admins and employees.</p>
        </div>

        {showCreateButton ? (
          <Link
            href="/users/new"
            className="rounded-md bg-black px-4 py-2 text-sm font-medium text-white hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand]"
            style={{ ["--brand" as any]: BRAND }}
          >
            Add User
          </Link>
        ) : (
          <button
            disabled
            className="cursor-not-allowed rounded-md bg-gray-200 px-4 py-2 text-sm text-gray-500"
            title="You don't have permission to create users"
          >
            Add User
          </button>
        )}
      </div>

      {/* Table */}
      <div className="rounded-lg mt-6 border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-[980px] w-full text-sm">
            <thead className="sticky top-0 z-10 bg-gray-50 dark:bg-neutral-800/60 border-b border-gray-200 dark:border-neutral-800">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-700 dark:text-gray-300">Name</th>
                <th className="text-left px-4 py-3 font-medium text-gray-700 dark:text-gray-300">Email</th>
                <th className="text-left px-4 py-3 font-medium text-gray-700 dark:text-gray-300">Phone</th>
                <th className="text-left px-4 py-3 font-medium text-gray-700 dark:text-gray-300">Role</th>
                <th className="text-left px-4 py-3 font-medium text-gray-700 dark:text-gray-300">Skill</th>
                <th className="text-left px-4 py-3 font-medium text-gray-700 dark:text-gray-300">Rank</th>
                {showActions && (
                  <th className="text-left px-4 py-3 font-medium text-gray-700 dark:text-gray-300">Actions</th>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 dark:divide-neutral-800">
              {loading || permsLoading ? (
                <tr>
                  <td colSpan={totalCols} className="px-4 py-6" aria-live="polite">
                    <div className="space-y-3">
                      <div className="h-3 w-1/3 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
                      <div className="h-3 w-2/3 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
                      <div className="h-3 w-1/2 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
                    </div>
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={totalCols} className="px-4 py-8 text-center text-gray-500">
                    No users found.
                  </td>
                </tr>
              ) : (
                users.map((u, i) => {
                  const typeSlug = u.type; // enum
                  const roleName = u.employee?.role?.name ?? (typeSlug === "ADMIN" ? "Admin" : "—");
                  const skills = typeSlug === "EMPLOYEE" ? u.employee?.skills ?? [] : [];
                  const rankName = typeSlug === "EMPLOYEE" ? u.employee?.rank?.name ?? "—" : "—";

                  const skillChips =
                    typeSlug === "EMPLOYEE" && skills.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {skills.map((es, idx) => {
                          const label = [
                            es.skill?.name ?? "",
                            es.proficiency?.name ? `(${es.proficiency.name})` : "",
                          ]
                            .join(" ")
                            .trim();

                          return (
                            <span
                              key={`${u.id}-${es.skillId}-${idx}`}
                              className="inline-flex items-center rounded-full bg-gray-100 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 px-2 py-0.5 text-xs text-gray-700 dark:text-gray-200"
                            >
                              {label || "—"}
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <span className="text-gray-500">—</span>
                    );

                  return (
                    <tr
                      key={u.id}
                      className={`transition-colors hover:bg-gray-100/70 dark:hover:bg-neutral-800 ${
                        i % 2 ? "bg-gray-50 dark:bg-neutral-900/60" : "bg-white dark:bg-neutral-900"
                      }`}
                    >
                      <td className="px-4 py-3">
                        {canView("users") ? (
                          <Link href={`/users/${u.id}`} className="hover:underline text-gray-900 dark:text-gray-100">
                            {u.name}
                          </Link>
                        ) : (
                          <span className="text-gray-900 dark:text-gray-100">{u.name}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{u.email}</td>
                      <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{u.phone || "—"}</td>
                      <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{roleName}</td>
                      <td className="px-4 py-3">{skillChips}</td>
                      <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{rankName}</td>

                      {showActions && (
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            {canUpdate("users") && (
                              <Link
                                href={`/users/${u.id}/edit`}
                                className="inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium bg-gray-100 dark:bg-neutral-800 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-neutral-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand]"
                                style={{ ["--brand" as any]: BRAND }}
                              >
                                Edit
                              </Link>
                            )}
                            {canDelete("users") && (
                              <button
                                onClick={() => confirmAndDelete(u)}
                                className="inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-red-500"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
