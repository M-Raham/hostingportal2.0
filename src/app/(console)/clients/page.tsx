// app/clients/page.tsx
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePermissions } from "@/lib/hooks/usePermissions";
import { toast } from "sonner";

type ClientStatus = "ACTIVE" | "INACTIVE" | "REFUNDED";

type ClientRow = {
  id: number; // client id
  status: ClientStatus;
  greetedOnce: boolean;
  packagesCount?: number;
  user: { id: number; name: string; email: string; phone?: string | null };
};

const STATUS_OPTIONS: ClientStatus[] = ["ACTIVE", "INACTIVE", "REFUNDED"];
const BRAND = "#3354A5";

export default function ClientsPage() {
  const [rows, setRows] = useState<ClientRow[]>([]);
  const [loading, setLoading] = useState(false);

  // ----- Permissions -----
  const { canCreate, canUpdate, loading: permsLoading } = usePermissions();
  const allowCreateClient = !permsLoading && canCreate("clients");
  const allowUpdateClient = !permsLoading && canUpdate("clients");

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/clients", { cache: "no-store" });
      if (!res.ok) {
        const msg = await extractMessage(res);
        toast.error(msg.slice(0, 200));
        return;
      }

      const json = await res.json();
      const arr: any[] = Array.isArray(json)
        ? json
        : Array.isArray(json?.data)
        ? json.data
        : [];

      // Normalize shape so UI is predictable
      const normalized: ClientRow[] = arr.map((c: any) => {
        const userObj = c.user ?? {};
        const name = userObj.name ?? c.name ?? "—";
        const email = userObj.email ?? c.email ?? "—";
        const phone = userObj.phone ?? c.phone ?? null;
        const uid = userObj.id ?? c.userId ?? 0;

        const packagesCount =
          typeof c.packagesCount === "number"
            ? c.packagesCount
            : typeof c._count?.packages === "number"
            ? c._count.packages
            : 0;

        return {
          id: Number(c.id),
          status: (c.status ?? "ACTIVE") as ClientStatus,
          greetedOnce: Boolean(c.greetedOnce),
          packagesCount,
          user: {
            id: Number(uid),
            name: String(name),
            email: String(email),
            phone,
          },
        };
      });

      setRows(normalized);
    } catch {
      toast.error("Failed to load clients.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  // Extract a human message from any response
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

  async function updateStatus(id: number, next: ClientStatus) {
    if (!allowUpdateClient) return; // hard guard
    const prev = rows.slice();
    setRows((r) => r.map((c) => (c.id === id ? { ...c, status: next } : c)));
    try {
      const res = await fetch(`/api/clients/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) {
        setRows(prev);
        const msg = await extractMessage(res);
        toast.error(msg.slice(0, 200));
      } else {
        toast.success("Status updated.");
      }
    } catch {
      setRows(prev);
      toast.error("Network error while updating status.");
    }
  }

  // columns incl. action
  const totalCols = 7;

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Clients</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            Manage all client accounts and statuses.
          </p>
        </div>

        {/* Create button gated by permission */}
        {allowCreateClient ? (
          <Link
            href="/clients/add"
            className="rounded-md bg-black px-4 py-2 text-sm text-white hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand]"
            style={{ ["--brand" as any]: BRAND }}
          >
            Add New Client
          </Link>
        ) : (
          <button
            disabled
            className="cursor-not-allowed rounded-md bg-gray-200 px-4 py-2 text-sm text-gray-500"
            title="You don't have permission to create clients"
          >
            Add New Client
          </button>
        )}
      </div>

      {/* Table container */}
      <div className="bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 border-b border-b-gray-200 sticky top-0 z-10">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">
                  No.
                </th>
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">
                  Name
                </th>
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">
                  Email
                </th>
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">
                  Phone
                </th>
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">
                  Packages
                </th>
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">
                  Status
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
                    No clients found.
                  </td>
                </tr>
              ) : (
                rows.map((c, i) => (
                  <tr
                    key={c.id}
                    className="odd:bg-white even:bg-gray-50 dark:odd:bg-neutral-900 dark:even:bg-neutral-900/60 hover:bg-gray-100/70 dark:hover:bg-neutral-800 transition-colors"
                  >
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{i + 1}</td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/clients/${c.id}`}
                        className="hover:underline text-gray-900 dark:text-gray-100"
                      >
                        {c.user?.name ?? "—"}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">
                      {c.user?.email ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">
                      {c.user?.phone ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">
                      {typeof c.packagesCount === "number" ? c.packagesCount : 0}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        className={`rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2 py-1 text-gray-800 dark:text-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand] ${
                          !allowUpdateClient
                            ? "cursor-not-allowed bg-gray-100 dark:bg-neutral-800 text-gray-500 dark:text-gray-400"
                            : ""
                        }`}
                        style={{ ["--brand" as any]: BRAND }}
                        value={c.status}
                        onChange={(e) =>
                          allowUpdateClient && updateStatus(c.id, e.target.value as ClientStatus)
                        }
                        disabled={!allowUpdateClient}
                        title={
                          allowUpdateClient
                            ? undefined
                            : "You don't have permission to update clients"
                        }
                      >
                        {STATUS_OPTIONS.map((s) => (
                          <option key={s} value={s}>
                            {s.replaceAll("_", " ")}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      {allowUpdateClient ? (
                        <Link
                          href={`/clients/${c.id}/edit`}
                          className="inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium bg-gray-100 dark:bg-neutral-800 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-neutral-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand]"
                          style={{ ["--brand" as any]: BRAND }}
                          title="Edit client"
                        >
                          Edit
                        </Link>
                      ) : (
                        <button
                          disabled
                          className="inline-flex cursor-not-allowed items-center rounded-md px-2.5 py-1 text-xs font-medium bg-gray-100 dark:bg-neutral-800 text-gray-400"
                          title="You don't have permission to edit clients"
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
