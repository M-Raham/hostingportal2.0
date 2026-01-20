// app/roles/_components/PermissionPicker.tsx
"use client";

import { useEffect, useMemo, useState } from "react";

export type PermissionItem = {
  key: string;   // "resource:action"
  label: string; // e.g. "View Users"
};

type Props = {
  roleId?: number;          // optional (used on edit page)
  includeWildcards?: boolean;
  selectedKeys: string[];
  onChange: (keys: string[]) => void;
};

export default function PermissionPicker({
  roleId,
  includeWildcards = false,
  selectedKeys,
  onChange,
}: Props) {
  const [all, setAll] = useState<PermissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  useEffect(() => {
    const url = new URL("/api/permissions", window.location.origin);
    if (roleId) url.searchParams.set("roleId", String(roleId));
    if (includeWildcards) url.searchParams.set("includeWildcards", "1");

    (async () => {
      setLoading(true);
      try {
        const res = await fetch(url.toString(), { cache: "no-store" });
        const j = await res.json();
        const items: PermissionItem[] = (j.items ?? []).map((x: any) => ({
          key: x.key,
          label: x.label,
        }));
        setAll(items);
        // If API also returned selected, merge them in (edit page)
        if (Array.isArray(j.selected) && roleId) {
          onChange(Array.from(new Set([...(selectedKeys ?? []), ...j.selected])));
        }
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roleId, includeWildcards]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return all;
    return all.filter(item => item.label.toLowerCase().includes(s));
  }, [all, q]);

  const total = all.length;
  const selectedCount = selectedKeys.length;

  const toggle = (key: string) => {
    if (selectedKeys.includes(key)) {
      onChange(selectedKeys.filter(k => k !== key));
    } else {
      onChange([...selectedKeys, key]);
    }
  };

  const selectAll = () => {
    onChange(filtered.reduce<string[]>((acc, it) => {
      if (!acc.includes(it.key)) acc.push(it.key);
      return acc;
    }, [...selectedKeys]));
  };

  const unselectAll = () => {
    const setFiltered = new Set(filtered.map(f => f.key));
    onChange(selectedKeys.filter(k => !setFiltered.has(k)));
  };

  return (
    <div className="mt-6 rounded-lg border">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search permissions…"
            className="w-64 rounded border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#3354A5]"
          />
          <span className="text-xs text-gray-600">
            Total: <b>{total}</b> · Selected: <b>{selectedCount}</b>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={selectAll}
            className="rounded border px-3 py-1 text-xs font-medium hover:bg-gray-50"
          >
            Select All (shown)
          </button>
          <button
            type="button"
            onClick={unselectAll}
            className="rounded border px-3 py-1 text-xs font-medium hover:bg-gray-50"
          >
            Unselect All (shown)
          </button>
        </div>
      </div>

      <div className="max-h-80 overflow-auto border-t">
        {loading ? (
          <div className="p-4 text-sm text-gray-500">Loading permissions…</div>
        ) : filtered.length === 0 ? (
          <div className="p-4 text-sm text-gray-500">No permissions found.</div>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-gray-100 text-left text-sm font-medium text-gray-600">
                <th className="px-4 py-2">Permission</th>
                <th className="px-4 py-2 text-right">Select</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((it) => {
                const checked = selectedKeys.includes(it.key);
                return (
                  <tr
                    key={it.key}
                    className="border-t text-sm text-gray-700 hover:bg-gray-50"
                  >
                    <td className="px-4 py-2">{it.label}</td>
                    <td className="px-4 py-2">
                      <div className="flex justify-end">
                        <input
                          type="checkbox"
                          className="h-4 w-4"
                          checked={checked}
                          onChange={() => toggle(it.key)}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
