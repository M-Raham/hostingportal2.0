// app/organizations/[id]/edit/page.tsx
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { toast } from "sonner";

/* ================= Types ================= */
type Pkg = {
  id: number;
  name: string;
  categoryId: number;
  expectedAmount: number;
};

type PackageCategory = {
  id: number;
  name: string;
  packages: Pkg[];
};

type PackageSelection = {
  categoryId: number | null;
  packageId: number | null;
  customPrice: string; // user input string
};

type FormLite = {
  id: number;
  name: string;
  isGlobal?: boolean | null;
};

type OrgDetail = {
  id: number;
  name: string;
  email?: string | null;
  // Existing relations (highly defensive parsing)
  packages?: Array<{
    categoryId?: number | null;
    packageId?: number | null;
    expectedAmount?: number | null;
    customPrice?: string | number | null;
  }>;
  forms?: Array<number | { id: number }>;
};

/* ================= Constants ================= */
const ORG_BASE = "/api/organizations";
const CATEGORIES_URL = "/api/categories";
const FORMS_URL = "/api/forms";
const CURRENCY = "USD";
const LOCALE = "en-US";
const BRAND = "#3354A5";

/* ================= Money helpers ================= */
const MONEY = new Intl.NumberFormat(LOCALE, { style: "currency", currency: CURRENCY });
const formatMoney = (n: number | undefined | null) => {
  const v = Number(n || 0);
  try {
    return MONEY.format(v);
  } catch {
    return `$${v.toFixed(2)}`;
  }
};
const parseMoneyInput = (input: string) => {
  const cleaned = (input || "").replace(/[^0-9.]/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
};

const genPassword = (length = 12) => {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789@#$&!";
  let out = "";
  for (let i = 0; i < length; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
  return out;
};

/* ================= Page ================= */
export default function EditOrganizationPage() {
  const router = useRouter();
  const params = useParams();
  const orgId = Number(params?.id);

  /* ===== Top form (name + email + password optional) ===== */
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [showErrors, setShowErrors] = useState(false);

  /* ===== Fetch state ===== */
  const [initialLoading, setInitialLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  /* ===== Categories (with embedded packages) ===== */
  const [categories, setCategories] = useState<PackageCategory[]>([]);
  const [catLoading, setCatLoading] = useState(true);
  const [catError, setCatError] = useState<string | null>(null);

  /* ===== Selected packages (editable rows) ===== */
  const [selectedPackages, setSelectedPackages] = useState<PackageSelection[]>([
    { categoryId: null, packageId: null, customPrice: "" },
  ]);

  /* ===== Forms (assign specific to org) ===== */
  const [allForms, setAllForms] = useState<FormLite[]>([]);
  const [formsLoading, setFormsLoading] = useState(true);
  const [formsError, setFormsError] = useState<string | null>(null);
  const [formsQuery, setFormsQuery] = useState("");
  const [selectedFormIds, setSelectedFormIds] = useState<number[]>([]);

  const specificForms = useMemo(() => {
    const base = allForms.filter(
      (f) => f.isGlobal === false || f.isGlobal === undefined || f.isGlobal === null
    );
    if (!formsQuery.trim()) return base;
    const q = formsQuery.toLowerCase();
    return base.filter((f) => f.name.toLowerCase().includes(q));
  }, [allForms, formsQuery]);

  const toggleForm = (id: number) => {
    setSelectedFormIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const selectAllVisible = () =>
    setSelectedFormIds((prev) => {
      const visibleIds = specificForms.map((f) => f.id);
      const merged = new Set([...prev, ...visibleIds]);
      return Array.from(merged);
    });
  const clearAllForms = () => setSelectedFormIds([]);

  const lastRowRef = useRef<HTMLDivElement | null>(null);

  /* ================= Load categories ================= */
  useEffect(() => {
    let mounted = true;
    (async () => {
      setCatLoading(true);
      setCatError(null);
      try {
        const res = await fetch(CATEGORIES_URL, { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const arr = Array.isArray(json?.data) ? json.data : [];
        const normalized: PackageCategory[] = arr.map((c: any) => ({
          id: Number(c.id),
          name: String(c.name),
          packages: Array.isArray(c.packages)
            ? c.packages.map((p: any) => ({
                id: Number(p.id),
                name: String(p.name),
                categoryId: Number(p.categoryId),
                expectedAmount: Number(p.expectedAmount ?? 0),
              }))
            : [],
        }));
        if (!mounted) return;
        setCategories(normalized);
      } catch (e: any) {
        if (!mounted) return;
        const msg = e?.message || "Failed to load categories";
        setCatError(msg);
        toast.error(msg);
      } finally {
        if (mounted) setCatLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  /* ================= Load forms ================= */
  useEffect(() => {
    let mounted = true;
    (async () => {
      setFormsLoading(true);
      setFormsError(null);
      try {
        const res = await fetch(FORMS_URL, { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const arr: any[] = Array.isArray(json) ? json : Array.isArray(json?.data) ? json.data : [];
        const normalized: FormLite[] = arr.map((f: any) => ({
          id: Number(f.id),
          name: String(f.name ?? `Form #${f.id}`),
          isGlobal: typeof f.isGlobal === "boolean" ? f.isGlobal : undefined,
        }));
        if (!mounted) return;
        setAllForms(normalized);
      } catch (e: any) {
        if (!mounted) return;
        const msg = e?.message || "Failed to load forms";
        setFormsError(msg);
        toast.error(msg);
      } finally {
        if (mounted) setFormsLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  /* ================= Load org detail ================= */
  useEffect(() => {
    let mounted = true;
    (async () => {
      setInitialLoading(true);
      try {
        const res = await fetch(`${ORG_BASE}/${orgId}`, { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json: OrgDetail | { data?: OrgDetail } = await res.json();
        const o: OrgDetail = (json as any)?.data ?? (json as any);

        if (!mounted) return;

        // Top fields
        setForm({
          name: String(o?.name ?? ""),
          email: String(o?.email ?? ""),
          password: "",
        });

        // Forms (accept array of ids OR array of objects)
        const formIds: number[] = Array.isArray(o?.forms)
          ? o!.forms
              .map((f: any) => (typeof f === "number" ? f : Number(f?.id)))
              .filter((n) => Number.isFinite(n))
          : [];
        setSelectedFormIds(formIds);

        // Packages (defensive normalization)
        const pkgRows: PackageSelection[] =
          Array.isArray(o?.packages) && o!.packages.length > 0
            ? o!.packages.map((p: any) => ({
                categoryId:
                  p?.categoryId != null && Number.isFinite(Number(p.categoryId))
                    ? Number(p.categoryId)
                    : null,
                packageId:
                  p?.packageId != null && Number.isFinite(Number(p.packageId))
                    ? Number(p.packageId)
                    : null,
                customPrice:
                  p?.customPrice != null
                    ? String(p.customPrice)
                    : p?.expectedAmount != null
                    ? String(Number(p.expectedAmount))
                    : "",
              }))
            : [{ categoryId: null, packageId: null, customPrice: "" }];

        setSelectedPackages(pkgRows);
      } catch (e: any) {
        const msg = e?.message || "Failed to load organization";
        toast.error(msg);
      } finally {
        if (mounted) setInitialLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [orgId]);

  /* ================= Custom WebApps optional rule ================= */
  const customWebAppsCategoryId = useMemo(() => {
    const norm = (s: string) => s.toLowerCase().replace(/\s+/g, "");
    const found = categories.find((c) => norm(c.name) === norm("Custom WebApps"));
    return found?.id ?? null;
  }, [categories]);

  const isPackageOptional = (categoryId: number | null) =>
    !!categoryId && customWebAppsCategoryId !== null && categoryId === customWebAppsCategoryId;

  /* ================= Price + helpers ================= */
  const derivedRowEstimate = (row: PackageSelection) => {
    const cat = categories.find((c) => c.id === row.categoryId);
    const pkg = cat?.packages.find((p) => p.id === row.packageId);
    const custom = parseMoneyInput(row.customPrice);
    return custom > 0 ? custom : pkg?.expectedAmount ?? 0;
  };

  const totalEstimated = useMemo(
    () => selectedPackages.reduce((sum, r) => sum + derivedRowEstimate(r), 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedPackages, categories]
  );

  const updatePackageRow = (index: number, updates: Partial<PackageSelection>) => {
    setSelectedPackages((prev) => prev.map((row, i) => (i === index ? { ...row, ...updates } : row)));
  };

  const addAnotherPackage = () => {
    setSelectedPackages((prev) => [
      ...prev,
      { categoryId: null, packageId: null, customPrice: "" },
    ]);
    setTimeout(() => lastRowRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
  };

  const removePackageAt = (index: number) => {
    setSelectedPackages((prev) => prev.filter((_, i) => i !== index));
  };

  /* ================= Validation ================= */
  const rowErrors = useMemo(() => {
    return selectedPackages.map((p) => {
      const categoryMissing = !p.categoryId;
      const packageMissing = !!p.categoryId && !isPackageOptional(p.categoryId) && !p.packageId;
      return { categoryMissing, packageMissing };
    });
  }, [selectedPackages, customWebAppsCategoryId]);

  const packagesValid = useMemo(
    () => rowErrors.every((r) => !r.categoryMissing && !r.packageMissing),
    [rowErrors]
  );

  const validateTop = () => {
    const next: { name?: string; email?: string } = {};
    if (!form.name.trim()) next.name = "Name is required.";
    if (!form.email.trim()) next.email = "Email is required.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const canSubmit = useMemo(() => {
    const okTop = form.name.trim().length > 0 && form.email.trim().length > 0;
    return okTop && packagesValid && !catLoading && !catError && !formsLoading && !formsError;
  }, [form, packagesValid, catLoading, catError, formsLoading, formsError]);

  /* ================= Submit ================= */
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setShowErrors(true);
    if (!validateTop() || !packagesValid) return;

    const normalizedPackages = selectedPackages.map((p) => {
      const base: any = {
        categoryId: p.categoryId,
        customPrice: p.customPrice?.trim() || undefined,
        expectedAmount: derivedRowEstimate(p),
        statusSlug: "NOT_STARTED", // keep consistent — backend may ignore/update
      };
      if (isPackageOptional(p.categoryId!) && !p.packageId) return base;
      return { ...base, packageId: p.packageId! };
    });

    const payload: any = {
      name: form.name.trim(),
      email: form.email.trim(),
      packages: normalizedPackages,
      forms: selectedFormIds,
    };
    if (form.password.trim()) payload.password = form.password.trim();

    setSaving(true);
    try {
      const res = await fetch(`${ORG_BASE}/${orgId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        let message = `Failed (HTTP ${res.status})`;
        try {
          const t = await res.json();
          message = `${message} ${t?.error ?? t?.message ?? ""}`.trim();
        } catch {}
        toast.error(message);
        return;
      }

      toast.success("Organization updated.");
      router.push(`/organizations/${orgId}`);
    } catch (err) {
      console.error(err);
      toast.error("Server error while saving changes.");
    } finally {
      setSaving(false);
    }
  }

  /* ================= UI ================= */
  return (
    <div className="p-6 space-y-6 max-w-4xl mx-auto" style={{ ["--brand" as any]: BRAND }}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">
            Edit Organization
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
            Update organization details, packages, and assigned forms.
          </p>
        </div>
        <button
          onClick={() => router.back()}
          className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
        >
          Back
        </button>
      </div>

      <div className="rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6">
        {/* Initial loader */}
        {initialLoading && (
          <div className="space-y-3 mb-6">
            <div className="h-4 w-40 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
            <div className="h-10 w-full animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
            <div className="h-10 w-2/3 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
          </div>
        )}

        {!initialLoading && (
          <form onSubmit={handleSubmit} className="space-y-6" noValidate>
            {/* Organization Info */}
            <section className="space-y-4">
              <h2 className="font-medium text-gray-900 dark:text-white">Organization Information</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {/* Name */}
                <div>
                  <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                    Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    placeholder="Organization Name"
                    className={`w-full rounded-md border px-3 py-2 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-neutral-900 ${
                      showErrors && errors.name
                        ? "border-red-500"
                        : "border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                    }`}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    aria-invalid={!!errors.name}
                    aria-describedby={errors.name ? "name-error" : undefined}
                    required
                  />
                  {showErrors && errors.name && (
                    <p id="name-error" className="mt-1 text-xs text-red-600">
                      {errors.name}
                    </p>
                  )}
                </div>

                {/* Email */}
                <div>
                  <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                    Email <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="email"
                    placeholder="Organization Email"
                    className={`w-full rounded-md border px-3 py-2 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-neutral-900 ${
                      showErrors && errors.email
                        ? "border-red-500"
                        : "border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                    }`}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? "email-error" : undefined}
                    required
                  />
                  {showErrors && errors.email && (
                    <p id="email-error" className="mt-1 text-xs text-red-600">
                      {errors.email}
                    </p>
                  )}
                </div>

                {/* Password reset (optional) */}
                <div className="md:col-span-2">
                  <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                    Reset Password <span className="text-gray-500">(optional)</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      placeholder="Set a new password (leave blank to keep current)"
                      className="w-full rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2"
                      type="password"
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                    />
                    <button
                      type="button"
                      className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                      onClick={() => setForm((p) => ({ ...p, password: genPassword() }))}
                      title="Generate password"
                    >
                      Generate
                    </button>
                    {form.password && (
                      <button
                        type="button"
                        className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(form.password);
                            toast.success("Password copied to clipboard.");
                          } catch {
                            toast.error("Clipboard not available.");
                          }
                        }}
                        title="Copy password"
                      >
                        Copy
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>

            <hr className="border-gray-200 dark:border-neutral-800" />

            {/* ===== Package Selection ===== */}
            <section className="space-y-4">
              <div className="flex items-baseline justify-start">
                <h2 className="font-medium text-gray-900 dark:text-white">Package Selection</h2>
              </div>

              {selectedPackages.map((row, index) => {
                const category = categories.find((c) => c.id === row.categoryId);
                const pkgs = category?.packages ?? [];
                const selectedPkg = row.packageId ? pkgs.find((p) => p.id === row.packageId) : undefined;
                const optional = isPackageOptional(row.categoryId);
                const isLast = index === selectedPackages.length - 1;
                const errs = rowErrors[index];

                return (
                  <div
                    key={index}
                    className="rounded-md border border-gray-200 dark:border-neutral-800 p-4 bg-white dark:bg-neutral-900 space-y-4"
                    ref={isLast ? lastRowRef : undefined}
                  >
                    {/* Row header */}
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-medium text-gray-900 dark:text-white">
                        Package #{index + 1}
                      </div>
                      {selectedPackages.length > 1 && (
                        <button
                          type="button"
                          className="text-sm text-red-600 hover:underline"
                          onClick={() => removePackageAt(index)}
                          aria-label={`Remove package #${index + 1}`}
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      {/* Category */}
                      <div>
                        <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                          Category <span className="text-red-600">*</span>
                        </label>
                        <select
                          className={`w-full rounded-md border px-3 py-2 text-gray-900 dark:text-white bg-white dark:bg-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2 ${
                            showErrors && errs.categoryMissing
                              ? "border-red-500"
                              : "border-gray-300 dark:border-neutral-700"
                          }`}
                          value={row.categoryId ?? ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            const id = val ? Number(val) : NaN;
                            updatePackageRow(index, {
                              categoryId: Number.isNaN(id) ? null : id,
                              packageId: null,
                              customPrice: "",
                            });
                          }}
                          disabled={catLoading || !!catError}
                          aria-invalid={showErrors && errs.categoryMissing}
                        >
                          <option value="">Select category</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        {showErrors && errs.categoryMissing && (
                          <p className="mt-1 text-xs text-red-600">Please select a category.</p>
                        )}
                        {!!row.categoryId && pkgs.length === 0 && (
                          <div className="mt-1 text-xs text-gray-600 dark:text-gray-400">
                            No packages in this category.
                          </div>
                        )}
                      </div>

                      {/* Package */}
                      <div>
                        <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                          Package {optional ? <span className="text-gray-500">(optional)</span> : <span className="text-red-600">*</span>}
                        </label>
                        <select
                          className={`w-full rounded-md border px-3 py-2 text-gray-900 dark:text-white bg-white dark:bg-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2 ${
                            showErrors && errs.packageMissing
                              ? "border-red-500"
                              : "border-gray-300 dark:border-neutral-700"
                          }`}
                          value={row.packageId ?? ""}
                          disabled={!row.categoryId || catLoading || !!catError}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) {
                              updatePackageRow(index, { packageId: null, customPrice: "" });
                              return;
                            }
                            const packageId = Number(val);
                            const sel = pkgs.find((p) => p.id === packageId);
                            updatePackageRow(index, {
                              packageId,
                              customPrice: sel?.expectedAmount ? String(sel.expectedAmount) : "",
                            });
                          }}
                          aria-invalid={showErrors && errs.packageMissing}
                        >
                          <option value="">{optional ? "Select package (optional)" : "Select package"}</option>
                          {pkgs.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} — Approx. {formatMoney(p.expectedAmount)}
                            </option>
                          ))}
                        </select>
                        {showErrors && errs.packageMissing && (
                          <p className="mt-1 text-xs text-red-600">Please select a package.</p>
                        )}
                      </div>

                      {/* Price override */}
                      <div className="sm:col-span-2">
                        <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                          Custom Price <span className="text-gray-500">(optional)</span>
                        </label>
                        <input
                          className="w-full rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2"
                          placeholder={
                            selectedPkg ? `Default ${formatMoney(selectedPkg.expectedAmount)}` : "e.g., 499"
                          }
                          value={row.customPrice}
                          onChange={(e) => updatePackageRow(index, { customPrice: e.target.value })}
                          inputMode="decimal"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              <div>
                <button
                  type="button"
                  className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                  onClick={addAnotherPackage}
                >
                  + Add Another Package
                </button>
              </div>

              {/* Totals */}
              <div className="flex items-center justify-between rounded-lg border border-gray-200 dark:border-neutral-800 p-3 bg-white dark:bg-neutral-900">
                <div className="text-sm text-gray-600 dark:text-gray-300">Total Estimated</div>
                <div className="font-medium text-gray-900 dark:text-white">{formatMoney(totalEstimated)}</div>
              </div>
            </section>

            <hr className="border-gray-200 dark:border-neutral-800" />

            {/* ===== Assign Forms (Specific visibility) ===== */}
            <section className="space-y-4">
              <div className="flex items-baseline justify-between flex-wrap gap-3">
                <h2 className="font-medium text-gray-900 dark:text-white">Assign Forms</h2>
                <div className="text-xs text-gray-600 dark:text-gray-400">
                  Only forms with <span className="font-semibold">Specific</span> visibility will be attached.
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-2">
                <input
                  className="w-[20rem] rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2"
                  placeholder="Search forms…"
                  value={formsQuery}
                  onChange={(e) => setFormsQuery(e.target.value)}
                />
                <button
                  type="button"
                  onClick={selectAllVisible}
                  className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800"
                  disabled={formsLoading || !!formsError || specificForms.length === 0}
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={clearAllForms}
                  className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800"
                >
                  Clear
                </button>
              </div>

              {/* List */}
              <div className="rounded-md border border-gray-200 dark:border-neutral-800 p-3 bg-white dark:bg-neutral-900">
                {formsLoading && <div className="text-sm text-gray-600 dark:text-gray-300">Loading forms…</div>}
                {formsError && <div className="text-sm text-red-600">{formsError}</div>}
                {!formsLoading && !formsError && specificForms.length === 0 && (
                  <div className="text-sm text-gray-600 dark:text-gray-300">No specific forms found.</div>
                )}
                {!formsLoading && !formsError && specificForms.length > 0 && (
                  <ul className="space-y-2 max-h-72 overflow-auto pr-1">
                    {specificForms.map((f) => {
                      const checked = selectedFormIds.includes(f.id);
                      return (
                        <li
                          key={f.id}
                          className="flex items-center justify-between rounded border border-gray-200 dark:border-neutral-800 px-3 py-2"
                        >
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              className="h-4 w-4"
                              checked={checked}
                              onChange={() => toggleForm(f.id)}
                            />
                            <span className="text-sm text-gray-900 dark:text-white">{f.name}</span>
                          </label>
                          {typeof f.isGlobal === "boolean" && (
                            <span className="text-[11px] px-2 py-0.5 rounded bg-gray-100 dark:bg-neutral-800 text-gray-700 dark:text-gray-300">
                              {f.isGlobal ? "Global" : "Specific"}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="mt-2 text-xs text-gray-600 dark:text-gray-400">
                  Selected: <span className="font-medium">{selectedFormIds.length}</span>
                </div>
              </div>
            </section>

            {/* Actions */}
            <div className="flex items-center justify-end pt-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                  onClick={() => router.push(`/organizations/${orgId}`)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  onClick={() => setShowErrors(true)}
                  disabled={!canSubmit || saving}
                  className="rounded-md bg-black px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand]"
                >
                  {saving ? "Saving…" : "Save Changes"}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
