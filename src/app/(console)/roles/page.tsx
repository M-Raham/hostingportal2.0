// app/roles/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePermissions } from "@/lib/hooks/usePermissions";
import { Trash } from "lucide-react";
import { toast } from "sonner";

type RoleRow = { id: number; name: string; permissionsCount: number };

export default function RolesPage() {
  const [rows, setRows] = useState<RoleRow[]>([]);
  const [loading, setLoading] = useState(true);

  const {
    canCreate,
    canView,
    canUpdate,
    canDelete,
    loading: permsLoading,
  } = usePermissions();

  async function loadRoles() {
    try {
      setLoading(true);
      const res = await fetch("/api/roles", { cache: "no-store" });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || "Failed to load roles");
      }
      const json = await res.json();
      setRows(json.data ?? []);
    } catch (e: any) {
      toast.error(e?.message || "Failed to load roles");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRoles();
  }, []);

  const showCreateButton = !permsLoading && canCreate("roles");
  const showActions = !permsLoading && (canUpdate("roles") || canDelete("roles"));
  const totalCols = useMemo(() => 3 + (showActions ? 1 : 0), [showActions]);

  async function handleDelete(r: RoleRow) {
    // ✅ Custom toast-based confirmation
    const confirmToast = toast(
      <div className="flex flex-col gap-3">
        <p className="text-sm text-gray-700">
          Are you sure you want to delete <strong>{r.name}</strong>?
        </p>
        <div className="flex gap-2">
          <button
            onClick={async () => {
              toast.dismiss(confirmToast);
              const t = toast.loading(`Deleting "${r.name}"…`);
              try {
                const res = await fetch(`/api/roles/${r.id}`, { method: "DELETE" });
                if (!res.ok) {
                  const j = await res.json().catch(() => ({}));
                  throw new Error(j?.error || "Failed to delete role");
                }
                toast.success(`Deleted "${r.name}"`);
                await loadRoles();
              } catch (e: any) {
                toast.error(e?.message || "Error deleting role");
              } finally {
                toast.dismiss(t);
              }
            }}
            className="rounded bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-700"
          >
            Delete
          </button>
          <button
            onClick={() => toast.dismiss(confirmToast)}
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
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-4xl">
        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-xl font-semibold text-gray-800">Roles</h1>

          {showCreateButton && (
            <Link
              href="/roles/add"
              className="rounded bg-black px-4 py-2 text-sm font-medium text-white hover:opacity-90 transition"
            >
              + Add Role
            </Link>
          )}
        </div>

        <div className="overflow-hidden rounded-lg bg-white border border-gray-200">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-gray-100 text-left font-medium text-gray-600">
                  <th className="px-6 py-3">No.</th>
                  <th className="px-6 py-3">Name</th>
                  <th className="px-6 py-3">Permissions</th>
                  {showActions && <th className="px-6 py-3">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {loading || permsLoading ? (
                  <tr>
                    <td colSpan={totalCols} className="px-6 py-6 text-center text-gray-500">
                      Loading…
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={totalCols} className="px-6 py-6 text-center text-gray-500">
                      No roles found.
                    </td>
                  </tr>
                ) : (
                  rows.map((r, i) => {
                    const nameCell = canView("roles") ? (
                      <Link href={`/roles/${r.id}`} className="hover:underline">
                        {r.name}
                      </Link>
                    ) : (
                      r.name
                    );

                    return (
                      <tr
                        key={r.id}
                        className="border-b border-b-gray-200 last:border-0 text-gray-700 hover:bg-gray-50"
                      >
                        <td className="px-6 py-3">{i + 1}</td>
                        <td className="px-6 py-3">{nameCell}</td>
                        <td className="px-6 py-3">
                          <span className="inline-flex items-center rounded bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700">
                            {r.permissionsCount}
                          </span>
                        </td>

                        {showActions && (
                          <td className="px-6 py-3">
                            <div className="flex items-center gap-5">
                              {canUpdate("roles") && (
                                <Link
                                  href={`/roles/${r.id}/edit`}
                                  className="rounded px-3 py-1 text-xs font-medium text-black bg-gray-100 hover:bg-gray-200"
                                >
                                  Edit
                                </Link>
                              )}
                              {canDelete("roles") && (
                                <button
                                  onClick={() => handleDelete(r)}
                                  className="cursor-pointer text-red-500"
                                  title="Delete role"
                                >
                                  <Trash className="w-4 h-4" />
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
    </div>
  );
}
