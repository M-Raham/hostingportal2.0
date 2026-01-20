// app/roles/add/page.tsx
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import PermissionPicker from "../_components/PermissionPicker";
import { toast } from "sonner";

export default function AddRolePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [permKeys, setPermKeys] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Please enter a role name.");
      return;
    }
    if (permKeys.length === 0) {
      toast.error("Select at least one permission.");
      return;
    }

    setSaving(true);
    setError(null);
    const t = toast.loading("Creating role…");

    try {
      const permissions = permKeys.map((k) => {
        const [resource, action] = k.split(":");
        return { resource, action };
      });

      const res = await fetch("/api/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), permissions }),
      });

      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Failed to create role");
      }

      toast.success(`Role "${name}" created`);
      router.push("/roles");
    } catch (err: any) {
      const msg = err?.message || "Failed to create role";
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
          <h1 className="text-lg font-semibold text-gray-800">Add Role</h1>
          <Link
            href="/roles"
            className="text-sm font-medium text-gray-600 hover:text-gray-800"
          >
            Back
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Role Name
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#3354A5]"
              placeholder="e.g., Admin"
              required
            />
          </div>

          {/* Permissions Table */}
          <PermissionPicker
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
            {saving ? "Saving…" : "Create Role"}
          </button>
        </form>
      </div>
    </div>
  );
}
