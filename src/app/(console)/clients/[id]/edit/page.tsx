"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { toast } from "sonner";

/* ================= Types ================= */
type Pkg = { id: number; name: string; expectedAmount: number; categoryId: number };
type PackageCategory = { id: number; name: string; packages: Pkg[] };

type PackageSelection = {
  categoryId: number | null;
  packageId: number | null;
  customPrice: string; // user input
  statusSlug: string;  // ← use slug (e.g., NOT_STARTED)
};

type ClientDto = {
  id: number | string;
  name: string;
  email: string;
  phone?: string | null;
  packages: Array<{
    categoryId: number | null;
    packageId: number | null;
    customPrice?: number | string | null;
    expectedAmount?: number | null;
    // backwards-compat: could be "status" (enum string) or "statusSlug"
    status?: string | null;
    statusSlug?: string | null;
  }>;
  forms?: Array<number> | Array<{ id: number; name?: string }>;
};

type FormLite = { id: number; name: string; isGlobal?: boolean | null };
type StatusLite = { id: number; slug: string; label: string; sortOrder?: number; isActive?: boolean };

/* ================= Constants ================= */
const CLIENTS_URL = "/api/clients";
const CATEGORIES_URL = "/api/categories";
const FORMS_URL = "/api/forms";
const STATUSES_URL = "/api/package-statuses";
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

export default function EditClientPage() {
  const router = useRouter();
  const { id: clientId } = useParams<{ id: string }>();

  /* ================= Client form (fields supported by PATCH) ================= */
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [showErrors, setShowErrors] = useState(false);
  const [initialLoaded, setInitialLoaded] = useState(false);

  /* ================= Categories ================= */
  const [categories, setCategories] = useState<PackageCategory[]>([]);
  const [catLoading, setCatLoading] = useState(true);
  const [catError, setCatError] = useState<string | null>(null);

  /* ================= Statuses ================= */
  const [statuses, setStatuses] = useState<StatusLite[]>([]);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  /* ================= Selected packages ================= */
  const [selectedPackages, setSelectedPackages] = useState<PackageSelection[]>([
    { categoryId: null, packageId: null, customPrice: "", statusSlug: "NOT_STARTED" },
  ]);

  /* ================= Forms ================= */
  const [allForms, setAllForms] = useState<FormLite[]>([]);
  const [formsLoading, setFormsLoading] = useState(true);
  const [formsError, setFormsError] = useState<string | null>(null);
  const [formsQuery, setFormsQuery] = useState("");
  const [selectedFormIds, setSelectedFormIds] = useState<number[]>([]);

  const specificForms = useMemo(() => {
    const base = allForms.filter((f) => f.isGlobal === false || f.isGlobal === undefined || f.isGlobal === null);
    if (!formsQuery.trim()) return base;
    const q = formsQuery.toLowerCase();
    return base.filter((f) => f.name.toLowerCase().includes(q));
  }, [allForms, formsQuery]);

  const toggleForm = (id: number) =>
    setSelectedFormIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const selectAllVisible = () =>
    setSelectedFormIds((prev) => Array.from(new Set([...prev, ...specificForms.map((f) => f.id)])));
  const clearAllForms = () => setSelectedFormIds([]);

  const [saving, setSaving] = useState(false);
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

  /* ================= Load statuses ================= */
  const loadStatuses = async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const res = await fetch(STATUSES_URL, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const arr: any[] = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
      const normalized: StatusLite[] = arr
        .map((s: any) => ({
          id: Number(s.id),
          slug: String(s.slug),
          label: String(s.label ?? s.slug),
          sortOrder: typeof s.sortOrder === "number" ? s.sortOrder : undefined,
          isActive: typeof s.isActive === "boolean" ? s.isActive : undefined,
        }))
        .filter((s) => s.slug); // must have slug
      setStatuses(normalized);
    } catch (e: any) {
      const msg = e?.message || "Failed to load statuses";
      setStatusError(msg);
      toast.error(msg);
    } finally {
      setStatusLoading(false);
    }
  };

  useEffect(() => {
    loadStatuses();
  }, []);

  /* ================= Load forms list ================= */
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

  /* ================= Load client ================= */
  useEffect(() => {
    if (catLoading || catError || statusLoading || statusError) return;
    let mounted = true;
    (async () => {
      try {
        const res = await fetch(`${CLIENTS_URL}/${clientId}`, { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { client: ClientDto };
        if (!mounted) return;

        setForm({
          name: data.client.name ?? "",
          email: data.client.email ?? "",
          phone: data.client.phone ?? "",
        });

        const rows: PackageSelection[] =
          (data.client.packages || []).map((p) => ({
            categoryId: p.categoryId ?? null,
            packageId: p.packageId ?? null,
            customPrice:
              typeof p.customPrice === "number"
                ? String(p.customPrice)
                : (p.customPrice ?? "") || "",
            statusSlug: (p.statusSlug || p.status || "NOT_STARTED") as string,
          })) || [];

        setSelectedPackages(
          rows.length
            ? rows
            : [{ categoryId: null, packageId: null, customPrice: "", statusSlug: "NOT_STARTED" }]
        );

        // Normalize assigned forms (accept number[] or {id:number}[])
        const f = data.client.forms;
        if (Array.isArray(f)) {
          const ids: number[] = f.map((x: any) => (typeof x === "number" ? x : Number(x?.id))).filter(Boolean);
          setSelectedFormIds(ids);
        } else {
          setSelectedFormIds([]);
        }

        setInitialLoaded(true);
      } catch (e: any) {
        console.error(e);
        toast.error(e?.message || "Failed to load client.");
      }
    })();
    return () => {
      mounted = false;
    };
  }, [catLoading, catError, statusLoading, statusError, clientId]);

  /* ================= Optional: WebApps rule ================= */
  const customWebAppsCategoryId = useMemo(() => {
    const norm = (s: string) => s.toLowerCase().replace(/\s+/g, "");
    const found = categories.find((c) => norm(c.name) === norm("Custom WebApps"));
    return found?.id ?? null;
  }, [categories]);

  const isPackageOptional = (categoryId: number | null) =>
    !!categoryId && customWebAppsCategoryId !== null && categoryId === customWebAppsCategoryId;

  const updatePackageRow = (index: number, updates: Partial<PackageSelection>) => {
    setSelectedPackages((prev) => prev.map((row, i) => (i === index ? { ...row, ...updates } : row)));
  };

  const addAnotherPackage = () => {
    setSelectedPackages((prev) => [
      ...prev,
      { categoryId: null, packageId: null, customPrice: "", statusSlug: "NOT_STARTED" },
    ]);
    setTimeout(() => lastRowRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
  };

  const removePackageAt = (index: number) => {
    setSelectedPackages((prev) => prev.filter((_, i) => i !== index));
  };

  /* ================= Derived prices ================= */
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

  /* ================= Validation ================= */
  const validateTop = () => {
    const next: { name?: string; email?: string } = {};
    if (!form.name.trim()) next.name = "Name is required.";
    if (!form.email.trim()) next.email = "Email is required.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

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

  const canSubmit = useMemo(() => {
    const okTop = form.name.trim().length > 0 && form.email.trim().length > 0;
    return okTop && packagesValid && !catLoading && !catError && !formsLoading && !formsError && !statusLoading && !statusError;
  }, [form, packagesValid, catLoading, catError, formsLoading, formsError, statusLoading, statusError]);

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
        statusSlug: p.statusSlug || "NOT_STARTED",
      };
      return p.packageId ? { ...base, packageId: p.packageId } : base;
    });

    const payload: any = {
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim() || undefined,
      packages: normalizedPackages,
      forms: selectedFormIds,
    };

    setSaving(true);
    try {
      const res = await fetch(`${CLIENTS_URL}/${clientId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        let msg = `Failed to update (HTTP ${res.status})`;
        try {
          const j = await res.json();
          if (j?.error) msg = j.error;
        } catch {}
        toast.error(msg);
        return;
      }

      toast.success(`Client "${form.name}" updated successfully.`);
      router.push("/clients");
    } catch (err) {
      console.error(err);
      toast.error("Server error while updating client.");
    } finally {
      setSaving(false);
    }
  }

  const resetAll = () => {
    router.refresh();
  };

  /* ================= Add Status Modal ================= */
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [newStatus, setNewStatus] = useState<{ slug: string; label: string; sortOrder?: string; isActive: boolean }>({
    slug: "",
    label: "",
    sortOrder: "",
    isActive: true,
  });
  const [addingStatus, setAddingStatus] = useState(false);

  const openAddStatus = () => setShowStatusModal(true);
  const closeAddStatus = () => {
    setShowStatusModal(false);
    setNewStatus({ slug: "", label: "", sortOrder: "", isActive: true });
  };

  const submitNewStatus = async () => {
    if (!newStatus.slug.trim() || !newStatus.label.trim()) {
      toast.error("Slug and Label are required.");
      return;
    }
    setAddingStatus(true);
    try {
      const body = {
        slug: newStatus.slug.trim().toUpperCase().replace(/\s+/g, "_"),
        label: newStatus.label.trim(),
        sortOrder: newStatus.sortOrder ? Number(newStatus.sortOrder) : undefined,
        isActive: newStatus.isActive,
      };
      const res = await fetch(STATUSES_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        let msg = `Failed to add status (HTTP ${res.status})`;
        try {
          const j = await res.json();
          if (j?.error) msg = j.error;
        } catch {}
        throw new Error(msg);
      }
      await loadStatuses();
      // Preselect newly created status in the last edited row (or all rows without explicit status)
      setSelectedPackages((prev) =>
        prev.map((r) => (!r.statusSlug || r.statusSlug === "NOT_STARTED" ? { ...r, statusSlug: body.slug } : r))
      );
      toast.success("Status added.");
      closeAddStatus();
    } catch (e: any) {
      toast.error(e?.message || "Failed to add status.");
    } finally {
      setAddingStatus(false);
    }
  };

  /* ================= UI ================= */
  return (
    <div className="p-6 space-y-6 max-w-4xl mx-auto" style={{ ["--brand" as any]: BRAND }}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">
            Edit Client
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
            Update the client and attached packages.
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
        {/* Loaders / errors */}
        {!initialLoaded && (
          <div className="space-y-3 mb-6">
            <div className="h-4 w-40 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
            <div className="h-10 w-full animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
            <div className="h-10 w-2/3 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
          </div>
        )}
        {(catLoading || statusLoading) && (
          <div className="text-sm text-gray-600 dark:text-gray-300 mb-2">Loading…</div>
        )}
        {(catError || statusError) && (
          <div className="text-sm text-red-600 mb-4">{catError || statusError} — try refreshing this page.</div>
        )}

        {initialLoaded && (
          <form onSubmit={handleSubmit} className="space-y-6" noValidate>
            {/* Client Info */}
            <section className="space-y-4">
              <h2 className="font-medium text-gray-900 dark:text-white">Client Information</h2>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                    Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    placeholder="Name"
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

                <div>
                  <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                    Email <span className="text-red-600">*</span>
                  </label>
                  <input
                    placeholder="Email"
                    type="email"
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

                <div>
                  <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                    Phone <span className="text-gray-500">(optional)</span>
                  </label>
                  <input
                    placeholder="e.g., +1 555 123 4567"
                    className="w-full rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>

                {/* Password disabled on edit */}
                <div>
                  <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1 text-opacity-70">
                    Password
                  </label>
                  <input
                    disabled
                    className="w-full rounded-md border border-gray-200 dark:border-neutral-800 bg-gray-50 dark:bg-neutral-800/60 px-3 py-2 text-gray-400 dark:text-neutral-400"
                    placeholder="Password changes are coming soon…"
                  />
                </div>
              </div>
            </section>

            <hr className="border-gray-200 dark:border-neutral-800" />

            {/* Packages */}
            <section className="space-y-4">
              <div className="flex items-baseline justify-start">
                <h2 className="font-medium text-gray-900 dark:text-white">Package Selection</h2>
              </div>

              {selectedPackages.map((pkg, index) => {
                const category = categories.find((c) => c.id === pkg.categoryId);
                const pkgs = category?.packages ?? [];
                const selectedPkg = pkg.packageId ? pkgs.find((p) => p.id === pkg.packageId) : undefined;
                const optional = isPackageOptional(pkg.categoryId);
                const isLast = index === selectedPackages.length - 1;

                const errs = (() => {
                  const categoryMissing = !pkg.categoryId;
                  const packageMissing = !!pkg.categoryId && !optional && !pkg.packageId;
                  return { categoryMissing, packageMissing };
                })();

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
                          value={pkg.categoryId ?? ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            const id = val ? Number(val) : NaN;
                            updatePackageRow(index, {
                              categoryId: Number.isNaN(id) ? null : id,
                              packageId: null,
                              customPrice: "",
                              statusSlug: pkg.statusSlug || "NOT_STARTED",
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
                        {!!pkg.categoryId && pkgs.length === 0 && (
                          <div className="mt-1 text-xs text-gray-600 dark:text-gray-400">
                            No packages in this category.
                          </div>
                        )}
                      </div>

                      {/* Package */}
                      <div>
                        <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                          Package{" "}
                          {optional ? (
                            <span className="text-gray-500">(optional)</span>
                          ) : (
                            <span className="text-red-600">*</span>
                          )}
                        </label>
                        <select
                          className={`w-full rounded-md border px-3 py-2 text-gray-900 dark:text-white bg-white dark:bg-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2 ${
                            showErrors && errs.packageMissing
                              ? "border-red-500"
                              : "border-gray-300 dark:border-neutral-700"
                          }`}
                          value={pkg.packageId ?? ""}
                          disabled={!pkg.categoryId || catLoading || !!catError}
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

                      {/* Status (from server) + Add Status button */}
                      <div className="sm:col-span-2">
                        <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                          Status
                        </label>
                        <div className="flex gap-2">
                          <select
                            className="w-full rounded-md border px-3 py-2 text-gray-900 dark:text-white bg-white dark:bg-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2 border-gray-300 dark:border-neutral-700"
                            value={pkg.statusSlug || "NOT_STARTED"}
                            onChange={(e) => updatePackageRow(index, { statusSlug: e.target.value })}
                            disabled={statusLoading || !!statusError}
                          >
                            {/* Ensure NOT_STARTED exists visually even if API is empty */}
                            {statuses.length === 0 && (
                              <option value="NOT_STARTED">Not Started</option>
                            )}
                            {statuses.map((s) => (
                              <option key={s.slug} value={s.slug}>
                                {s.label} 
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            className="whitespace-nowrap rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800"
                            onClick={openAddStatus}
                          >
                            + Add status
                          </button>
                        </div>
                        <p className="mt-1 text-xs text-gray-500">
                          Set or adjust the status of this package. Defaults to <strong>NOT_STARTED</strong>.
                        </p>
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
                          value={pkg.customPrice}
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
                <div className="font-medium text-gray-900 dark:text-white">
                  {formatMoney(totalEstimated)}
                </div>
              </div>
            </section>

            <hr className="border-gray-200 dark:border-neutral-800" />

            {/* Assign Forms */}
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
                  <div className="text-sm text-gray-600 dark:text-gray-300">No forms found.</div>
                )}
                {!formsLoading && !formsError && specificForms.length > 0 && (
                  <ul className="space-y-2 max-h-72 overflow-auto pr-1">
                    {specificForms.map((f) => {
                      const checked = selectedFormIds.includes(f.id);
                      return (
                        <li key={f.id} className="flex items-center justify-between rounded border border-gray-200 dark:border-neutral-800 px-3 py-2">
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
                  onClick={resetAll}
                >
                  Reset
                </button>
                <button
                  type="submit"
                  onClick={() => setShowErrors(true)}
                  disabled={!canSubmit || saving}
                  className="rounded-md bg-black px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand]"
                  style={{ ["--brand" as any]: BRAND }}
                >
                  {saving ? "Saving…" : "Update Client"}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* ===== Add Status Modal ===== */}
      {showStatusModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Add Status</h3>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
              Create a new package status for assignments.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">Slug *</label>
                <input
                  className="w-full rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand]"
                  placeholder="e.g., READY_FOR_QA"
                  value={newStatus.slug}
                  onChange={(e) => setNewStatus((s) => ({ ...s, slug: e.target.value }))}
                />
                <p className="mt-1 text-xs text-gray-500">Uppercase snake-case recommended.</p>
              </div>

              <div>
                <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">Label *</label>
                <input
                  className="w-full rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand]"
                  placeholder="e.g., Ready for QA"
                  value={newStatus.label}
                  onChange={(e) => setNewStatus((s) => ({ ...s, label: e.target.value }))}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">Sort Order</label>
                  <input
                    className="w-full rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand]"
                    placeholder="e.g., 4"
                    inputMode="numeric"
                    value={newStatus.sortOrder}
                    onChange={(e) => setNewStatus((s) => ({ ...s, sortOrder: e.target.value }))}
                  />
                </div>
                <label className="flex items-center gap-2 mt-6">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={newStatus.isActive}
                    onChange={(e) => setNewStatus((s) => ({ ...s, isActive: e.target.checked }))}
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">Active</span>
                </label>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800"
                onClick={closeAddStatus}
                disabled={addingStatus}
              >
                Cancel
              </button>
              <button
                type="button"
                className="rounded-md bg-black px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
                onClick={submitNewStatus}
                disabled={addingStatus}
              >
                {addingStatus ? "Adding…" : "Add Status"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
