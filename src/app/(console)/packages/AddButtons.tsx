// app/packages/AddButtons.tsx
"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export type Category = { id: number; name: string };

type Props = {
  categories: Category[];
  onChange?: () => void | Promise<void>;
  // NEW granular create permissions (optional for backward compatibility)
  canCreateCategory?: boolean;
  canCreatePackage?: boolean;
  canCreateAddon?: boolean;
};

export default function AddButtons({
  categories,
  onChange,
  canCreateCategory = false,
  canCreatePackage = false,
  canCreateAddon = false,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = React.useState<null | "category" | "package" | "addon">(null);
  const [pending, setPending] = React.useState(false);

  const close = () => setOpen(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setPending(true);

    try {
      let url = "";
      let payload: Record<string, any> = {};
      let createdLabel = "Item";

      if (open === "category") {
        url = "/api/categories";
        const name = String(fd.get("name") || "").trim();
        if (!name) throw new Error("Name is required");
        payload = { name };
        createdLabel = `Category "${name}"`;
      }

      if (open === "package") {
        url = "/api/packages";
        const categoryId = Number(fd.get("categoryId"));
        const name = String(fd.get("name") || "").trim();
        const expectedAmount = Number(fd.get("expectedAmount"));
        if (!categoryId) throw new Error("Valid category is required");
        if (!name) throw new Error("Package name is required");
        if (Number.isNaN(expectedAmount)) throw new Error("Valid expected amount is required");
        payload = { categoryId, name, expectedAmount };
        createdLabel = `Package "${name}"`;
      }

      if (open === "addon") {
        url = "/api/addons";
        const name = String(fd.get("name") || "").trim();
        const price = Number(fd.get("price"));
        if (!name) throw new Error("Add-on name is required");
        if (Number.isNaN(price)) throw new Error("Valid price is required");
        payload = { name, price };
        createdLabel = `Add-on "${name}"`;
      }

      const res = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        let msg = `Request failed (${res.status})`;
        try {
          const j = await res.json();
          if (typeof j?.error === "string") msg = j.error;
        } catch {
          const t = await res.text().catch(() => "");
          if (t?.startsWith("<!DOCTYPE html")) {
            msg = "Received HTML (likely middleware/redirect). Ensure middleware skips /api/*.";
          } else if (t) {
            msg = t;
          }
        }
        throw new Error(msg);
      }

      form.reset();
      close();

      // refresh lists
      await onChange?.();
      router.refresh();
      toast.success(`${createdLabel} created successfully.`);
    } catch (err: any) {
      toast.error(err?.message ?? "Something went wrong");
    } finally {
      setPending(false);
    }
  }

  // If user has none of the create permissions, render nothing.
  if (!canCreateCategory && !canCreatePackage && !canCreateAddon) return null;

  return (
    <div className="relative">
      <div className="flex gap-2">
        {canCreateCategory && (
          <button
            type="button"
            onClick={() => setOpen("category")}
            className="rounded-md bg-black text-white px-4 py-2 text-sm hover:bg-black/85"
          >
            Add Category
          </button>
        )}

        {canCreatePackage && (
          <button
            type="button"
            onClick={() => setOpen("package")}
            className="rounded-md bg-black text-white px-4 py-2 text-sm hover:bg-black/85"
          >
            Add Package
          </button>
        )}

        {canCreateAddon && (
          <button
            type="button"
            onClick={() => setOpen("addon")}
            className="rounded-md bg-black text-white px-4 py-2 text-sm hover:bg-black/85"
          >
            Add Add-on
          </button>
        )}
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={close} // close on outside click
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()} // prevent closing when clicking inside
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold">
                {open === "category" && "Add Category"}
                {open === "package" && "Add Package"}
                {open === "addon" && "Add Add-on"}
              </h3>
              <button type="button" onClick={close} className="text-gray-500 hover:text-gray-700" aria-label="Close">
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {open === "category" && (
                <label className="block">
                  <span className="text-sm text-gray-700">Category Name</span>
                  <input
                    name="name"
                    required
                    minLength={2}
                    className="mt-1 w-full rounded-md border px-3 py-2 outline-none focus:ring"
                    placeholder="e.g., Landing Pages"
                  />
                </label>
              )}

              {open === "package" && (
                <>
                  <label className="block">
                    <span className="text-sm text-gray-700">Category</span>
                    <select
                      name="categoryId"
                      required
                      className="mt-1 w-full rounded-md border px-3 py-2 outline-none focus:ring bg-white"
                      defaultValue=""
                    >
                      <option value="" disabled>
                        Select a category
                      </option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-sm text-gray-700">Package Name</span>
                    <input
                      name="name"
                      required
                      minLength={2}
                      className="mt-1 w-full rounded-md border px-3 py-2 outline-none focus:ring"
                      placeholder="e.g., Sales Page"
                    />
                  </label>

                  <label className="block">
                    <span className="text-sm text-gray-700">Expected Amount (USD)</span>
                    <input
                      name="expectedAmount"
                      type="number"
                      step="1"
                      min={0}
                      required
                      className="mt-1 w-full rounded-md border px-3 py-2 outline-none focus:ring"
                      placeholder="e.g., 2500"
                    />
                  </label>
                </>
              )}

              {open === "addon" && (
                <>
                  <label className="block">
                    <span className="text-sm text-gray-700">Add-on Name</span>
                    <input
                      name="name"
                      required
                      minLength={2}
                      className="mt-1 w-full rounded-md border px-3 py-2 outline-none focus:ring"
                      placeholder="e.g., SEO Optimization"
                    />
                  </label>

                  <label className="block">
                    <span className="text-sm text-gray-700">Price (USD)</span>
                    <input
                      name="price"
                      type="number"
                      step="1"
                      min={0}
                      required
                      className="mt-1 w-full rounded-md border px-3 py-2 outline-none focus:ring"
                      placeholder="e.g., 200"
                    />
                  </label>
                </>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button type="button" onClick={close} className="rounded-md border px-4 py-2 text-sm">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className="rounded-md bg-[#3354A5] px-4 py-2 text-sm text-white hover:opacity-90 disabled:opacity-50"
                >
                  {pending ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
