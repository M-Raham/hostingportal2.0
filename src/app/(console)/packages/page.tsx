// app/packages/page.tsx
"use client";

import React, { useState } from "react";
import useSWR from "swr";
import AddButtons from "./AddButtons";
import { usePermissions } from "@/lib/hooks/usePermissions";
import { toast } from "sonner";

/** ---------- Types aligned to schema ---------- */
type Package = {
  id: number;
  // relation field exists in DB but not needed here (we receive packages inside categories)
  // categoryId is on the DB model; we don't need it in UI fetch shape if we group by category
  name: string;
  /** Decimal(12,2) comes back as string from API */
  expectedAmount: string | number;
};

type PackageCategory = {
  id: number;
  name: string;
  packages: Package[];
};

type AddOn = {
  id: number;
  name: string;
  /** Decimal(12,2) as string/number from API */
  price: string | number;
};

type ApiListResp<T> = { ok: boolean; data: T };

/** ---------- API endpoints ---------- */
const API = {
  categories: "/api/categories", // returns categories with nested packages
  addons: "/api/addons",
};

/** ---------- Helpers ---------- */
const fetcher = async <T,>(url: string): Promise<T> => {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) {
    const msg = await r.text().catch(() => r.statusText);
    throw new Error(msg || `Request failed ${r.status}`);
  }
  return r.json();
};

// Money formatter that accepts string/number (2dp)
const fmtMoney = (v: number | string, currency = "USD") => {
  const n = typeof v === "string" ? Number(v) : v;
  const safe = Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
};

// simple cents-safe string maker
const toFixed2String = (v: string | number) => {
  const n = typeof v === "string" ? Number(v) : v;
  return Number.isFinite(n) ? n.toFixed(2) : "0.00";
};

/** ---------- Mini UI helpers ---------- */
function Kebab() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5 text-gray-500" aria-hidden="true">
      <circle cx="10" cy="4" r="1.6" />
      <circle cx="10" cy="10" r="1.6" />
      <circle cx="10" cy="16" r="1.6" />
    </svg>
  );
}

function Menu({
  open,
  onClose,
  children,
  align = "right",
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  align?: "left" | "right";
}) {
  if (!open) return null;
  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} />
      <div
        className="absolute z-40 mt-2 min-w-40 rounded-xl border bg-white shadow-lg ring-1 ring-black/5"
        style={{ [align === "right" ? "right" : "left"]: 0 } as React.CSSProperties}
        role="menu"
      >
        <div className="p-1">{children}</div>
      </div>
    </>
  );
}

function MenuItem({
  label,
  onClick,
  tone = "default",
}: {
  label: string;
  onClick?: () => void;
  tone?: "default" | "danger";
}) {
  const base = "w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-gray-50";
  return (
    <button
      className={tone === "danger" ? base + " text-red-600 hover:bg-red-50" : base}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}

function Divider() {
  return <div className="my-1 h-px bg-gray-100" />;
}

function Modal({
  open,
  title,
  children,
  onClose,
}: {
  open: boolean;
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-3 text-base font-semibold">{title}</div>
        {children}
      </div>
    </div>
  );
}

/** ---------- API helpers ---------- */
async function apiPatch(url: string, data: any) {
  const r = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

async function apiDelete(url: string) {
  const r = await fetch(url, { method: "DELETE" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

/** ---------- Page ---------- */
export default function CatalogPageClient() {
  const {
    data: catResp,
    error: catErr,
    isLoading: catLoading,
    mutate: mutateCategories,
  } = useSWR<ApiListResp<PackageCategory[]>>(API.categories, fetcher);

  const {
    data: addonResp,
    error: addonErr,
    isLoading: addonLoading,
    mutate: mutateAddons,
  } = useSWR<ApiListResp<AddOn[]>>(API.addons, fetcher);

  const categories = catResp?.data ?? [];
  const addons = addonResp?.data ?? [];

  const anyLoading = catLoading || addonLoading;
  const anyError = catErr || addonErr;

  // granular permissions
  const { canCreate, canUpdate, canDelete, loading: permsLoading } = usePermissions();

  const allowCreateCategory = !permsLoading && canCreate("categories");
  const allowCreatePackage = !permsLoading && canCreate("packages");
  const allowCreateAddon = !permsLoading && canCreate("addons");

  const allowUpdateCategory = !permsLoading && canUpdate("categories");
  const allowDeleteCategory = !permsLoading && canDelete("categories");

  const allowUpdatePackage = !permsLoading && canUpdate("packages");
  const allowDeletePackage = !permsLoading && canDelete("packages");

  const allowUpdateAddon = !permsLoading && canUpdate("addons");
  const allowDeleteAddon = !permsLoading && canDelete("addons");

  // local modals state
  const [editModal, setEditModal] = useState<
    | {
        type: "category" | "package" | "addon";
        id: number;
        payload: Record<string, any>;
      }
    | null
  >(null);

  const [confirmModal, setConfirmModal] = useState<
    | {
        type: "category" | "package" | "addon";
        id: number;
        label: string;
      }
    | null
  >(null);

  const handleCatalogChanged = async () => {
    await Promise.all([mutateCategories(), mutateAddons()]);
  };

  return (
    <div className="px-6 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Catalog</h1>
          <p className="text-sm text-gray-500">Manage categories, packages, and add-ons.</p>
        </div>

        {(allowCreateCategory || allowCreatePackage || allowCreateAddon) && (
          <AddButtons
            categories={categories.map((c) => ({ id: c.id, name: c.name }))}
            onChange={handleCatalogChanged}
            canCreateCategory={allowCreateCategory}
            canCreatePackage={allowCreatePackage}
            canCreateAddon={allowCreateAddon}
          />
        )}
      </div>

      {anyLoading && (
        <div className="mb-6 rounded-lg border bg-white p-4 text-sm text-gray-600">Loading catalog…</div>
      )}

      {anyError && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Failed to load data.{" "}
          <button
            onClick={() => {
              mutateCategories();
              mutateAddons();
            }}
            className="ml-2 rounded bg-red-600 px-2 py-1 text-white"
            type="button"
          >
            Retry
          </button>
        </div>
      )}

      {/* ---------- Categories & Packages ---------- */}
      <section className="mb-10 space-y-6">
        {!anyLoading && categories.length === 0 ? (
          <div className="rounded-xl border bg-white p-6 text-gray-500">No categories yet.</div>
        ) : (
          categories.map((cat) => (
            <CategoryCard
              key={cat.id}
              cat={cat}
              canEdit={allowUpdateCategory}
              canDelete={allowDeleteCategory}
              onEditCategory={(name) =>
                setEditModal({
                  type: "category",
                  id: cat.id,
                  payload: { name },
                })
              }
              onDeleteCategory={() =>
                setConfirmModal({
                  type: "category",
                  id: cat.id,
                  label: cat.name,
                })
              }
              pkgPerms={{ canEdit: allowUpdatePackage, canDelete: allowDeletePackage }}
              onEditPackage={(pack) =>
                setEditModal({
                  type: "package",
                  id: pack.id,
                  payload: {
                    name: pack.name,
                    expectedAmount: toFixed2String(pack.expectedAmount),
                  },
                })
              }
              onDeletePackage={(pack) =>
                setConfirmModal({
                  type: "package",
                  id: pack.id,
                  label: pack.name,
                })
              }
            />
          ))
        )}
      </section>

      {/* ---------- Add-ons grid ---------- */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <div className="text-base font-semibold">Add-ons</div>
        </div>

        {!anyLoading && addons.length === 0 ? (
          <div className="rounded-xl border bg-white p-6 text-gray-500">No add-ons yet.</div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {addons.map((a) => (
              <AddonCard
                key={a.id}
                addon={a}
                canEdit={allowUpdateAddon}
                canDelete={allowDeleteAddon}
                onEdit={() =>
                  setEditModal({
                    type: "addon",
                    id: a.id,
                    payload: {
                      name: a.name,
                      price: toFixed2String(a.price),
                    },
                  })
                }
                onDelete={() =>
                  setConfirmModal({
                    type: "addon",
                    id: a.id,
                    label: a.name,
                  })
                }
              />
            ))}
          </div>
        )}
      </section>

      {/* ---------- Edit modal ---------- */}
      <Modal
        open={!!editModal}
        title={
          editModal
            ? `Edit ${
                editModal.type === "category"
                  ? "Category"
                  : editModal.type === "package"
                  ? "Package"
                  : "Add-on"
              }`
            : ""
        }
        onClose={() => setEditModal(null)}
      >
        {editModal && (
          <EditForm
            type={editModal.type}
            initial={editModal.payload}
            onCancel={() => setEditModal(null)}
            onSave={async (payload) => {
              const base =
                editModal.type === "category"
                  ? "/api/categories"
                  : editModal.type === "package"
                  ? "/api/packages"
                  : "/api/addons";
              try {
                await apiPatch(`${base}/${editModal.id}`, payload);
                setEditModal(null);
                await handleCatalogChanged();
                toast.success("Updated successfully.");
              } catch (e: any) {
                toast.error(
                  e?.message?.slice?.(0, 160) || "Failed to update. Check permissions or API route."
                );
              }
            }}
          />
        )}
      </Modal>

      {/* ---------- Confirm delete modal ---------- */}
      <Modal open={!!confirmModal} title="Confirm delete" onClose={() => setConfirmModal(null)}>
        {confirmModal && (
          <div>
            <p className="text-sm text-gray-600">
              This will permanently delete <span className="font-medium">{confirmModal.label}</span>.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button className="rounded-xl border px-4 py-2 text-sm" onClick={() => setConfirmModal(null)} type="button">
                Cancel
              </button>
              <button
                className="rounded-xl bg-red-600 px-4 py-2 text-sm text-white"
                onClick={async () => {
                  const base =
                    confirmModal.type === "category"
                      ? "/api/categories"
                      : confirmModal.type === "package"
                      ? "/api/packages"
                      : "/api/addons";
                  try {
                    await apiDelete(`${base}/${confirmModal.id}`);
                    setConfirmModal(null);
                    await handleCatalogChanged();
                    toast.success("Deleted.");
                  } catch (e: any) {
                    toast.error(
                      e?.message?.slice?.(0, 160) ||
                        "Delete failed. It may have dependencies or insufficient permissions."
                    );
                  }
                }}
                type="button"
              >
                Delete
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/** ---------- Category card ---------- */
function CategoryCard({
  cat,
  canEdit,
  canDelete,
  onEditCategory,
  onDeleteCategory,
  pkgPerms,
  onEditPackage,
  onDeletePackage,
}: {
  cat: PackageCategory;
  canEdit: boolean;
  canDelete: boolean;
  onEditCategory: (name: string) => void;
  onDeleteCategory: () => void;
  pkgPerms: { canEdit: boolean; canDelete: boolean };
  onEditPackage: (p: Package) => void;
  onDeletePackage: (p: Package) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const showMenu = canEdit || canDelete;

  return (
    <div className="relative rounded-2xl border bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <div className="text-lg font-semibold">{cat.name}</div>
          <p className="text-xs text-gray-500">
            {cat.packages?.length || 0} package{(cat.packages?.length || 0) === 1 ? "" : "s"}
          </p>
        </div>

        {showMenu && (
          <div className="relative">
            <button
              className="rounded-lg p-2 hover:bg-gray-50"
              onClick={() => setMenuOpen((v) => !v)}
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
            >
              <Kebab />
            </button>
            <Menu open={menuOpen} onClose={() => setMenuOpen(false)}>
              {canEdit && <MenuItem label="Edit" onClick={() => onEditCategory(cat.name)} />}
              {canEdit && canDelete && <Divider />}
              {canDelete && <MenuItem label="Delete" tone="danger" onClick={onDeleteCategory} />}
            </Menu>
          </div>
        )}
      </div>

      {/* Packages list */}
      {cat.packages?.length ? (
        <div className="divide-y rounded-xl border">
          {cat.packages.map((p) => (
            <PackageRow
              key={p.id}
              pack={p}
              canEdit={pkgPerms.canEdit}
              canDelete={pkgPerms.canDelete}
              onEdit={() => onEditPackage(p)}
              onDelete={() => onDeletePackage(p)}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed p-4 text-sm text-gray-500">No packages in this category.</div>
      )}
    </div>
  );
}

function PackageRow({
  pack,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
}: {
  pack: Package;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const showMenu = canEdit || canDelete;

  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0">
        <div className="truncate text-sm font-medium">{pack.name}</div>
        <div className="text-xs text-gray-500">{fmtMoney(pack.expectedAmount)}</div>
      </div>

      {showMenu && (
        <div className="relative">
          <button
            className="rounded-lg p-2 hover:bg-gray-50"
            onClick={() => setOpen((v) => !v)}
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
          >
            <Kebab />
          </button>
          <Menu open={open} onClose={() => setOpen(false)}>
            {canEdit && <MenuItem label="Edit" onClick={onEdit} />}
            {canEdit && canDelete && <Divider />}
            {canDelete && <MenuItem label="Delete" tone="danger" onClick={onDelete} />}
          </Menu>
        </div>
      )}
    </div>
  );
}

/** ---------- Add-on card ---------- */
function AddonCard({
  addon,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
}: {
  addon: AddOn;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const showMenu = canEdit || canDelete;

  return (
    <div className="relative rounded-2xl border bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{addon.name}</div>
          <div className="text-xs text-gray-500">{fmtMoney(addon.price)}</div>
        </div>

        {showMenu && (
          <div className="relative">
            <button
              className="rounded-lg p-2 hover:bg-gray-50"
              onClick={() => setOpen((v) => !v)}
              type="button"
              aria-haspopup="menu"
              aria-expanded={open}
            >
              <Kebab />
            </button>
            <Menu open={open} onClose={() => setOpen(false)}>
              {canEdit && <MenuItem label="Edit" onClick={onEdit} />}
              {canEdit && canDelete && <Divider />}
              {canDelete && <MenuItem label="Delete" tone="danger" onClick={onDelete} />}
            </Menu>
          </div>
        )}
      </div>
    </div>
  );
}

/** ---------- Edit form (shared) ---------- */
function EditForm({
  type,
  initial,
  onSave,
  onCancel,
}: {
  type: "category" | "package" | "addon";
  initial: Record<string, any>;
  onSave: (payload: Record<string, any>) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState<string>(String(initial.name ?? ""));
  // keep as string to preserve 2dp exactly
  const [expectedAmount, setExpectedAmount] = useState<string>(toFixed2String(initial.expectedAmount ?? "0"));
  const [price, setPrice] = useState<string>(toFixed2String(initial.price ?? "0"));
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    try {
      if (type === "category") {
        await onSave({ name: name.trim() });
      } else if (type === "package") {
        await onSave({
          name: name.trim(),
          expectedAmount: expectedAmount.trim(), // send string; backend parses to Decimal
        });
      } else {
        await onSave({
          name: name.trim(),
          price: price.trim(), // string for Decimal
        });
      }
      toast.success("Saved.");
    } catch (e: any) {
      toast.error(e?.message?.slice?.(0, 160) || "Save failed.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {/* name */}
      <div>
        <label className="mb-1 block text-xs font-medium text-gray-600">Name</label>
        <input
          className="w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#3354A5]/30"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          minLength={2}
          maxLength={120}
        />
      </div>

      {/* conditional fields */}
      {type === "package" && (
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Expected Amount</label>
          <input
            type="number"
            className="w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#3354A5]/30"
            value={expectedAmount}
            onChange={(e) => setExpectedAmount(e.target.value)}
            min={0}
            step="0.01"
          />
        </div>
      )}

      {type === "addon" && (
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Price</label>
          <input
            type="number"
            className="w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#3354A5]/30"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            min={0}
            step="0.01"
          />
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className="rounded-xl border px-4 py-2 text-sm" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="rounded-xl bg-[#3354A5] px-4 py-2 text-sm text-white" disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}
