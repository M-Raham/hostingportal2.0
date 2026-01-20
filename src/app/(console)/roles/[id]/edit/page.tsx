"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import PermissionPicker from "../../_components/PermissionPicker";
import { toast } from "sonner";

type RoleDetail = { id: number; name: string };

function parseId(raw: unknown): number | null {
  if (Array.isArray(raw)) raw = raw[0];
  if (typeof raw !== "string") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export default function EditRolePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const roleId = useMemo(() => parseId(params?.id), [params]);
  const [role, setRole] = useState<RoleDetail | null>(null);
  const [name, setName] = useState("");
  const [permKeys, setPermKeys] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load role basics
  useEffect(() => {
    let cancelled = false;

    (async () => {
      if (roleId == null) {
        toast.error("Invalid role id in URL.");
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/roles/${roleId}`, { cache: "no-store" });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j.error || `Failed with status ${res.status}`);
        }
        const j = await res.json();
        if (cancelled) return;
        setRole({ id: j.id, name: j.name });
        setName(j.name);
        // permKeys get hydrated by PermissionPicker via ?roleId=
      } catch (e: any) {
        if (!cancelled) {
          const msg = e?.message || "Failed to fetch role";
          setError(msg);
          toast.error(msg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [roleId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (roleId == null) {
      toast.error("Invalid role id.");
      return;
    }
    if (!name.trim()) {
      toast.error("Please enter a role name.");
      return;
    }

    setSaving(true);
    setError(null);
    const t = toast.loading("Saving changes…");
    try {
      // Update name
      const res1 = await fetch(`/api/roles/${roleId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      if (!res1.ok) {
        const j = await res1.json().catch(() => ({}));
        throw new Error(j.error || "Failed to update role");
      }

      // Sync permissions
      const res2 = await fetch(`/api/roles/${roleId}/permissions`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keys: permKeys }),
      });
      if (!res2.ok) {
        const j = await res2.json().catch(() => ({}));
        throw new Error(j.error || "Failed to update permissions");
      }

      toast.success("Role updated");
      router.push("/roles");
    } catch (err: any) {
      const msg = err?.message || "Failed to save changes";
      setError(msg);
      toast.error(msg);
    } finally {
      toast.dismiss(t);
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-2xl rounded-lg bg-white p-6 shadow">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-lg font-semibold text-gray-800">Edit Role</h1>
          <Link
            href="/roles"
            className="text-sm font-medium text-gray-600 hover:text-gray-800"
          >
            Back
          </Link>
        </div>

        {roleId == null ? (
          <p className="text-sm text-red-600">Invalid role id in URL.</p>
        ) : loading ? (
          <p className="text-sm text-gray-600">Loading…</p>
        ) : role ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Role Name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#3354A5]"
                required
              />
            </div>

            {/* Permissions Table (preselects via roleId) */}
            <PermissionPicker
              key={roleId} // force clean remount if URL changes
              roleId={roleId}
              selectedKeys={permKeys}
              onChange={setPermKeys}
              includeWildcards={false}
            />

            {error && <p className="text-sm text-red-600">{error}</p>}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded bg-[#3354A5] px-4 py-2 text-sm font-medium text-white hover:bg-[#274287] disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save Changes"}
            </button>
          </form>
        ) : (
          <p className="text-sm text-red-600">{error || "Role not found"}</p>
        )}
      </div>
    </div>
  );
}
