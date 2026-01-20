"use client";

import useSWR from "swr";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { usePermissions } from "@/lib/hooks/usePermissions";

type ApiList<T> = { ok: boolean; data: T[] };
type TeamRow = {
  id: number;
  name: string;
  teamLeadName?: string | null;
  membersCount: number;
  createdAt: string;
};

const fetcher = (url: string) => fetch(url, { cache: "no-store" }).then((r) => r.json());
const BRAND = "#3354A5";

/** Confirm Modal (replaces confirm()) */
function Confirm({
  open,
  title = "Confirm",
  body = "Are you sure?",
  confirmText = "Confirm",
  cancelText = "Cancel",
  onConfirm,
  onCancel,
  busy = false,
}: {
  open: boolean;
  title?: string;
  body?: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold text-gray-900">{title}</h3>
        <p className="mt-1 text-sm text-gray-600">{body}</p>
        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
            onClick={onCancel}
            disabled={busy}
          >
            {cancelText}
          </button>
          <button
            className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "Deleting…" : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function TeamsPage() {
  const { data, error, mutate } = useSWR<ApiList<TeamRow>>("/api/teams", fetcher);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmFor, setConfirmFor] = useState<number | null>(null);

  const { canCreate, canView, canUpdate, canDelete, loading: permsLoading } = usePermissions();

  const isLoading = (!data && !error) || permsLoading;
  const showCreateButton = !permsLoading && canCreate("teams");
  const showActions = !permsLoading && (canUpdate("teams") || canDelete("teams"));

  const totalCols = useMemo(() => 4 + (showActions ? 1 : 0), [showActions]);

  const performDelete = async (id: number) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/teams/${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Failed to delete team");
      toast.success("Team deleted successfully");
      mutate();
    } catch (e: any) {
      toast.error(e?.message || "Failed to delete team");
    } finally {
      setBusyId(null);
      setConfirmFor(null);
    }
  };

  if (error) {
    return (
      <div className="p-6 text-red-600 dark:text-red-400">
        Failed to load teams
      </div>
    );
  }

  const rows = data?.data ?? [];

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">
            Teams
          </h1>
          <p className="mt-0.5 text-sm text-gray-500">
            Manage team structure, leads, and member counts.
          </p>
        </div>

        {showCreateButton ? (
          <Link
            href="/teams/create"
            className="inline-flex items-center gap-2 rounded-md bg-black px-4 py-2 text-sm font-medium text-white hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand]"
            style={{ ["--brand" as any]: BRAND }}
          >
            <span className="inline-block text-base leading-none">＋</span>
            Create Team
          </Link>
        ) : (
          <button
            disabled
            className="cursor-not-allowed rounded-md bg-gray-200 px-4 py-2 text-sm text-gray-500"
            title="You don't have permission to create teams"
          >
            Create Team
          </button>
        )}
      </div>

      {/* Table */}
      <div className="rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
        <div className="border-b border-gray-200 dark:border-neutral-800 px-4 py-3">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">All Teams</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-[720px] w-full text-sm">
            <thead className="sticky top-0 z-10 bg-gray-50 dark:bg-neutral-800/60 border-b border-gray-200 dark:border-neutral-800 text-gray-700 dark:text-gray-300">
              <tr>
                <th className="w-16 px-4 py-3 text-left font-medium">No.</th>
                <th className="px-4 py-3 text-left font-medium">Team name</th>
                <th className="px-4 py-3 text-left font-medium">Team lead</th>
                <th className="px-4 py-3 text-left font-medium">Team members</th>
                {showActions && <th className="px-4 py-3 text-right font-medium">Actions</th>}
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 dark:divide-neutral-800">
              {isLoading ? (
                <tr>
                  <td colSpan={totalCols} className="px-4 py-6" aria-live="polite">
                    <div className="space-y-3">
                      <div className="h-3 w-1/3 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
                      <div className="h-3 w-2/3 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
                      <div className="h-3 w-1/2 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
                    </div>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={totalCols} className="px-4 py-8 text-center text-gray-500">
                    No teams yet.
                  </td>
                </tr>
              ) : (
                rows.map((t, i) => (
                  <tr
                    key={t.id}
                    className={`transition-colors hover:bg-gray-100/70 dark:hover:bg-neutral-800 ${
                      i % 2 ? "bg-gray-50 dark:bg-neutral-900/60" : "bg-white dark:bg-neutral-900"
                    }`}
                  >
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{i + 1}</td>

                    <td className="px-4 py-3">
                      {canView("teams") ? (
                        <Link
                          href={`/teams/${t.id}`}
                          className="text-gray-900 dark:text-gray-100 hover:underline"
                        >
                          {t.name}
                        </Link>
                      ) : (
                        <span className="text-gray-900 dark:text-gray-100">{t.name}</span>
                      )}
                    </td>

                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">
                      {t.teamLeadName || "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">
                      {t.membersCount}
                    </td>

                    {showActions && (
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          {canUpdate("teams") && (
                            <Link
                              href={`/teams/${t.id}`}
                              className="inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium bg-gray-100 dark:bg-neutral-800 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-neutral-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand]"
                              style={{ ["--brand" as any]: BRAND }}
                            >
                              Edit
                            </Link>
                          )}
                          {canDelete("teams") && (
                            <button
                              disabled={busyId === t.id}
                              onClick={() => setConfirmFor(t.id)}
                              className="inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-red-500 disabled:opacity-50"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirm Delete Modal */}
      <Confirm
        open={confirmFor !== null}
        title="Delete team?"
        body="This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        busy={busyId !== null}
        onCancel={() => setConfirmFor(null)}
        onConfirm={() => confirmFor !== null && performDelete(confirmFor)}
      />
    </div>
  );
}
