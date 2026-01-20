// app/organizations/page.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { usePermissions } from "@/lib/hooks/usePermissions";

type OrganizationRow = {
  id: number;
  name: string;
  packagesCount?: number;
};

const BRAND = "#3354A5";

export default function OrganizationsPage() {
  const [rows, setRows] = useState<OrganizationRow[]>([]);
  const [loading, setLoading] = useState(false);

  // ----- Permissions -----
  const { canCreate, canUpdate, loading: permsLoading } = usePermissions();
  const allowCreateOrg = !permsLoading && canCreate("organizations");
  const allowUpdateOrg = !permsLoading && canUpdate("organizations");

  async function extractMessage(res: Response) {
    try {
      const text = await res.text();
      try {
        const j = JSON.parse(text);
        return j?.error || j?.message || j?.detail || text || res.statusText;
      } catch {
        return text || res.statusText;
      }
    } catch {
      return res.statusText;
    }
  }

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/organizations", { cache: "no-store" });
      if (!res.ok) {
        const msg = await extractMessage(res);
        toast.error(msg.slice(0, 200));
        return;
      }

      const json = await res.json();
      const arr: any[] = Array.isArray(json) ? json : Array.isArray(json?.data) ? json.data : [];

      const normalized: OrganizationRow[] = arr.map((o: any) => {
        const packagesCount =
          typeof o.packagesCount === "number"
            ? o.packagesCount
            : typeof o._count?.packages === "number"
            ? o._count.packages
            : 0;

        return {
          id: Number(o.id),
          name: String(o.name ?? "—"),
          packagesCount,
        };
      });

      setRows(normalized);
    } catch {
      toast.error("Failed to load organizations.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const totalCols = 4; // No., Organization, Packages, Action

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Organizations</h1>
          <p className="mt-0.5 text-sm text-gray-500">Manage organizations and their packages.</p>
        </div>

        {/* Add button (permission-gated) */}
        {allowCreateOrg ? (
          <Link
            href="/organizations/add"
            className="rounded-md bg-black px-4 py-2 text-sm text-white hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand]"
            style={{ ["--brand" as any]: BRAND }}
          >
            Add New Organization
          </Link>
        ) : (
          <button
            disabled
            className="cursor-not-allowed rounded-md bg-gray-200 px-4 py-2 text-sm text-gray-500"
            title="You don't have permission to create organizations"
          >
            Add New Organization
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 border-b border-b-gray-200 sticky top-0 z-10">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">
                  No.
                </th>
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">
                  Organization
                </th>
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">
                  Packages
                </th>
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">
                  Action
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 dark:divide-neutral-200">
              {loading ? (
                <tr>
                  <td colSpan={totalCols} className="px-4 py-6" aria-live="polite">
                    <div className="space-y-2">
                      <div className="h-3 w-1/3 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
                      <div className="h-3 w-2/3 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
                      <div className="h-3 w-1/2 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
                    </div>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={totalCols} className="px-4 py-6 text-center text-gray-500">
                    No organizations found.
                  </td>
                </tr>
              ) : (
                rows.map((o, i) => (
                  <tr
                    key={o.id}
                    className="odd:bg-white even:bg-gray-50 dark:odd:bg-neutral-900 dark:even:bg-neutral-900/60 hover:bg-gray-100/70 dark:hover:bg-neutral-800 transition-colors"
                  >
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{i + 1}</td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/organizations/${o.id}`}
                        className="hover:underline text-gray-900 dark:text-gray-100"
                      >
                        {o.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">
                      {typeof o.packagesCount === "number" ? o.packagesCount : 0}
                    </td>
                    <td className="px-4 py-3">
                      {allowUpdateOrg ? (
                        <Link
                          href={`/organizations/${o.id}/edit`}
                          className="inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium bg-gray-100 dark:bg-neutral-800 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-neutral-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand]"
                          style={{ ["--brand" as any]: BRAND }}
                          title="Edit organization"
                        >
                          Edit
                        </Link>
                      ) : (
                        <button
                          disabled
                          className="inline-flex cursor-not-allowed items-center rounded-md px-2.5 py-1 text-xs font-medium bg-gray-100 dark:bg-neutral-800 text-gray-400"
                          title="You don't have permission to edit organizations"
                        >
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
