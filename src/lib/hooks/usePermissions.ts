// lib/hooks/usePermissions.ts
"use client";

import { useState, useEffect } from "react";

type PermissionCache = {
  permissions: string[]; // e.g. ["packages_view","packages_update"]
  loading: boolean;
  error: string | null;
};

let globalCache: PermissionCache | null = null;
const listeners = new Set<(cache: PermissionCache) => void>();

/* ---------- notify all subscribers ---------- */
function notifyListeners() {
  if (globalCache) {
    listeners.forEach((listener) => listener(globalCache!));
  }
}

/* ---------- fetch current user's permissions ---------- */
async function fetchPermissions(): Promise<string[]> {
  const res = await fetch("/api/me/permissions", { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to load permissions (${res.status})`);
  const data = await res.json();
  return Array.isArray(data.permissions) ? data.permissions : [];
}

/* ---------- tiny normalizers (same as backend) ---------- */
const norm = (x: string) => (x || "").trim().toLowerCase();
const snake = (x: string) =>
  norm(x).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/_{2,}/g, "_");
const canonResource = (r: string) => snake(r);
const actionKey = (resource: string, action: string) =>
  `${canonResource(resource)}_${norm(action)}`;

/* ---------- utility helpers ---------- */
function hasPerm(perms: string[], resource: string, action: string): boolean {
  return perms.includes(actionKey(resource, action));
}

function hasAnyPerm(perms: string[], resource: string): boolean {
  const actions = ["view", "create", "update", "delete"];
  return actions.some((a) => hasPerm(perms, resource, a));
}

/* ---------- main hook ---------- */
export function usePermissions() {
  const [cache, setCache] = useState<PermissionCache>(
    globalCache || { permissions: [], loading: true, error: null }
  );

  useEffect(() => {
    listeners.add(setCache);

    // Fetch permissions if not cached
    if (!globalCache) {
      globalCache = { permissions: [], loading: true, error: null };
      notifyListeners();

      fetchPermissions()
        .then((permissions) => {
          globalCache = { permissions, loading: false, error: null };
          notifyListeners();
        })
        .catch((e: any) => {
          globalCache = {
            permissions: [],
            loading: false,
            error: e?.message ?? "Failed to load permissions",
          };
          notifyListeners();
        });
    }

    return () => {
      listeners.delete(setCache);
    };
  }, []);

  /* ---------- exposed API ---------- */
  return {
    permissions: cache.permissions,
    loading: cache.loading,
    error: cache.error,

    // Canonical helpers
    can: (resource: string, action: "view" | "create" | "update" | "delete" | string) =>
      hasPerm(cache.permissions, resource, action),

    canAny: (resource: string) => hasAnyPerm(cache.permissions, resource),

    canCreate: (resource: string) => hasPerm(cache.permissions, resource, "create"),
    canView: (resource: string) => hasPerm(cache.permissions, resource, "view"),
    canUpdate: (resource: string) => hasPerm(cache.permissions, resource, "update"),
    canDelete: (resource: string) => hasPerm(cache.permissions, resource, "delete"),
  };
}
