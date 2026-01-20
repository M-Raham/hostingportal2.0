"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { usePermissions } from "@/lib/hooks/usePermissions";
import { toast } from "sonner";

type Role = { id: number; name: string };
type Skill = { id: number; name: string };
type Proficiency = { id: number; name: string; level?: number };
type Rank = { id: number; name: string; level: number };

function pickList<T = unknown>(x: any): T[] {
  if (Array.isArray(x?.data)) return x.data as T[];
  if (Array.isArray(x?.items)) return x.items as T[];
  if (Array.isArray(x)) return x as T[];
  return [];
}

type SelectedSkillRow = {
  skillId: number;
  proficiencyId: number;
  skillName: string;
  proficiencyName: string;
};

type NewUserPayload = {
  name: string;
  email: string;
  phone: string;
  password: string;
  employee: {
    roleId: number;
    rankId: number;
    skills: { skillId: number; proficiencyId: number }[];
  };
};

const BRAND = "#3354A5";

export default function NewUserPage() {
  const router = useRouter();
  const { loading: permsLoading } = usePermissions();

  // Base user
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");

  // Employee fields & lookups
  const [roles, setRoles] = useState<Role[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [proficiencies, setProficiencies] = useState<Proficiency[]>([]);
  const [ranks, setRanks] = useState<Rank[]>([]);

  const [roleId, setRoleId] = useState<number | "">("");
  const [rankId, setRankId] = useState<number | "">("");

  // Current pickers for adding a skill row
  const [selectedSkillId, setSelectedSkillId] = useState<number | "">("");
  const [selectedProficiencyId, setSelectedProficiencyId] = useState<number | "">("");

  // Multi-skill list
  const [selectedSkills, setSelectedSkills] = useState<SelectedSkillRow[]>([]);

  // Modals
  const [skillModalOpen, setSkillModalOpen] = useState(false);
  const [newSkillName, setNewSkillName] = useState("");
  const [rankModalOpen, setRankModalOpen] = useState(false);
  const [newRankLevel, setNewRankLevel] = useState<number | "">("");

  // UX state
  const [submitting, setSubmitting] = useState(false);
  const [bootLoading, setBootLoading] = useState(true);
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [rolesRes, skillsRes, profsRes, ranksRes] = await Promise.all([
          fetch("/api/roles", { cache: "no-store", headers: { Accept: "application/json" } }),
          fetch("/api/skills", { cache: "no-store", headers: { Accept: "application/json" } }),
          fetch("/api/proficiencies", { cache: "no-store", headers: { Accept: "application/json" } }),
          fetch("/api/ranks", { cache: "no-store", headers: { Accept: "application/json" } }),
        ]);

        const [r1, r2, r3, r4] = await Promise.all([
          rolesRes.json(),
          skillsRes.json(),
          profsRes.json(),
          ranksRes.json(),
        ]);

        const allRoles = pickList<Role>(r1);
        const rolesNoAdmin = allRoles.filter((r) => !/^\s*admin\s*$/i.test(r.name));
        setRoles(rolesNoAdmin);
        setSkills(pickList<Skill>(r2));
        setProficiencies(pickList<Proficiency>(r3));
        setRanks(pickList<Rank>(r4));
      } catch (err) {
        console.error("Init fetch error:", err);
        toast.error("Failed to load lookups.");
      } finally {
        setBootLoading(false);
      }
    })();
  }, []);

  // ---------- Validation ----------
  const emailOk = useMemo(() => /\S+@\S+\.\S+/.test(email.trim()), [email]);
  const phoneOk = useMemo(() => phone.trim().replace(/\D/g, "").length >= 7, [phone]);
  const passwordOk = useMemo(() => password.trim().length >= 6, [password]);
  const nameOk = useMemo(() => name.trim().length >= 2, [name]);
  const roleOk = useMemo(() => !!roleId, [roleId]);
  const rankOk = useMemo(() => !!rankId, [rankId]); // rank now REQUIRED
  const skillsOk = useMemo(() => selectedSkills.length > 0, [selectedSkills]);

  const fieldErrors = {
    name: nameOk ? null : "Please enter a valid name.",
    email: emailOk ? null : "Enter a valid email address.",
    phone: phoneOk ? null : "Enter a valid phone number.",
    password: passwordOk ? null : "Password must be at least 6 characters.",
    roleId: roleOk ? null : "Select a role.",
    rankId: rankOk ? null : "Select a rank.",
    skills: skillsOk ? null : "Add at least one skill with proficiency.",
  };

  const canSubmit = Object.values(fieldErrors).every((e) => e === null);

  // ---------- Skills list ops ----------
  function addSkillRow() {
    if (!selectedSkillId || !selectedProficiencyId) return;
    const skill = skills.find((s) => s.id === Number(selectedSkillId));
    const prof = proficiencies.find((p) => p.id === Number(selectedProficiencyId));
    if (!skill || !prof) return;

    setSelectedSkills((prev) => {
      const idx = prev.findIndex((r) => r.skillId === skill.id);
      const row: SelectedSkillRow = {
        skillId: skill.id,
        proficiencyId: prof.id,
        skillName: skill.name,
        proficiencyName: prof.name,
      };
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = row;
        return next;
      }
      return [...prev, row];
    });

    setSelectedSkillId("");
    setSelectedProficiencyId("");
  }

  function removeSkillRow(id: number) {
    setSelectedSkills((prev) => prev.filter((r) => r.skillId !== id));
  }

  // ---------- Submit ----------
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setShowErrors(true);
    if (!canSubmit || submitting) return;
    setSubmitting(true);

    // Guard: prevent Admin assignment
    const chosenRole = roles.find((r) => r.id === Number(roleId));
    if (chosenRole && /^\s*admin\s*$/i.test(chosenRole.name)) {
      toast.error("You cannot assign the Admin role from this form.");
      setSubmitting(false);
      return;
    }

    const payload: NewUserPayload = {
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      password,
      employee: {
        roleId: Number(roleId),
        rankId: Number(rankId),
        skills: selectedSkills.map((r) => ({
          skillId: r.skillId,
          proficiencyId: r.proficiencyId,
        })),
      },
    };

    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (json.ok) {
        toast.success("Employee created.");
        router.push("/users");
      } else {
        console.error("Create user error:", json);
        toast.error(json.error || "Failed to create user.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to create user.");
    } finally {
      setSubmitting(false);
    }
  }

  // ---------- Create Skill / Rank ----------
  const createNewSkill = useCallback(async () => {
    if (!newSkillName.trim()) return;
    try {
      const res = await fetch("/api/skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ name: newSkillName.trim() }),
      });
      const json = await res.json();
      if (json.ok) {
        const ref = await fetch("/api/skills", { cache: "no-store" });
        const refJson = await ref.json();
        setSkills(pickList<Skill>(refJson));
        setNewSkillName("");
        setSkillModalOpen(false);
        toast.success("Skill created.");
      } else {
        toast.error(json.error || "Failed to create skill.");
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to create skill.");
    }
  }, [newSkillName]);

  const createNewRank = useCallback(async () => {
    if (newRankLevel === "" || !Number.isFinite(Number(newRankLevel)) || Number(newRankLevel) <= 0) return;
    try {
      const res = await fetch("/api/ranks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ level: Number(newRankLevel) }),
      });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error || "Failed to create rank.");
        return;
      }
      const ref = await fetch("/api/ranks", { cache: "no-store" });
      const refJson = await ref.json();
      const fresh = pickList<Rank>(refJson);
      setRanks(fresh);
      const created = fresh.find((r) => r.level === Number(newRankLevel));
      if (created) setRankId(created.id);
      setRankModalOpen(false);
      setNewRankLevel("");
      toast.success("Rank created.");
    } catch (e) {
      console.error(e);
      toast.error("Failed to create rank.");
    }
  }, [newRankLevel]);

  // Close modals with ESC
  useEffect(() => {
    function onEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setSkillModalOpen(false);
        setRankModalOpen(false);
      }
    }
    if (skillModalOpen || rankModalOpen) {
      document.addEventListener("keydown", onEsc);
      return () => document.removeEventListener("keydown", onEsc);
    }
  }, [skillModalOpen, rankModalOpen]);

  if (permsLoading || bootLoading) {
    return (
      <div className="p-6">
        <div className="rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6">
          <div className="space-y-3">
            <div className="h-4 w-40 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
            <div className="h-10 w-full animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
            <div className="h-10 w-2/3 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" style={{ ["--brand" as any]: BRAND }}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">
            Add Employee
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
            Fill all fields. Skills must include at least one entry with proficiency.
          </p>
        </div>
        <button
          onClick={() => router.back()}
          className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
        >
          Back
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 space-y-6"
      >
        {/* Basic user */}
        <section className="space-y-4">
          <h2 className="font-medium text-gray-900 dark:text-white">Basic Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                Name <span className="text-red-600">*</span>
              </label>
              <input
                className={`w-full rounded-md border px-3 py-2 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2 ${
                  showErrors && fieldErrors.name ? "border-red-500" : "border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                }`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={!!(showErrors && fieldErrors.name)}
              />
              {showErrors && fieldErrors.name && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.name}</p>
              )}
            </div>

            <div>
              <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                Email <span className="text-red-600">*</span>
              </label>
              <input
                type="email"
                className={`w-full rounded-md border px-3 py-2 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2 ${
                  showErrors && fieldErrors.email ? "border-red-500" : "border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                }`}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={!!(showErrors && fieldErrors.email)}
              />
              {showErrors && fieldErrors.email && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                Phone <span className="text-red-600">*</span>
              </label>
              <input
                className={`w-full rounded-md border px-3 py-2 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2 ${
                  showErrors && fieldErrors.phone ? "border-red-500" : "border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                }`}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                aria-invalid={!!(showErrors && fieldErrors.phone)}
                placeholder="e.g., +92 3xx xxxxxxx"
              />
              {showErrors && fieldErrors.phone && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p>
              )}
            </div>

            <div>
              <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                Password <span className="text-red-600">*</span>
              </label>
              <input
                type="password"
                className={`w-full rounded-md border px-3 py-2 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2 ${
                  showErrors && fieldErrors.password ? "border-red-500" : "border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                }`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={!!(showErrors && fieldErrors.password)}
                placeholder="Min 6 characters"
              />
              {showErrors && fieldErrors.password && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.password}</p>
              )}
            </div>
          </div>
        </section>

        <hr className="border-gray-200 dark:border-neutral-800" />

        {/* Employee fields */}
        <section className="space-y-5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-medium text-gray-900 dark:text-white">Employee Details</h2>
            <span className="text-xs text-gray-500">Fields marked <span className="text-red-600">*</span> are required</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                Role <span className="text-red-600">*</span>
              </label>
              <select
                className={`w-full rounded-md border px-3 py-2 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand] ${
                  showErrors && fieldErrors.roleId ? "border-red-500" : "border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                }`}
                value={roleId}
                onChange={(e) => setRoleId(e.target.value ? Number(e.target.value) : "")}
                required
                disabled={!roles.length}
                aria-invalid={!!(showErrors && fieldErrors.roleId)}
              >
                <option value="">{roles.length ? "Select role" : "No roles found"}</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              {showErrors && fieldErrors.roleId && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.roleId}</p>
              )}
              {!roles.length && (
                <p className="mt-1 text-xs text-amber-600">No roles available. Create one in Roles first.</p>
              )}
            </div>

            <div>
              <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">
                Rank <span className="text-red-600">*</span>
              </label>
              <select
                className={`w-full rounded-md border px-3 py-2 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand] ${
                  showErrors && fieldErrors.rankId ? "border-red-500" : "border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                }`}
                value={rankId}
                onChange={(e) => setRankId(e.target.value ? Number(e.target.value) : "")}
                aria-invalid={!!(showErrors && fieldErrors.rankId)}
              >
                <option value="">{ranks.length ? "Select rank" : "No ranks found"}</option>
                {ranks.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} {r.level ? `(L${r.level})` : ""}
                  </option>
                ))}
              </select>
              {showErrors && fieldErrors.rankId && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.rankId}</p>
              )}
            </div>

            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={() => setRankModalOpen(true)}
                className="w-full rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
              >
                + Add Rank
              </button>
            </div>
          </div>

          {/* Skill + Proficiency picker */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-medium text-gray-900 dark:text-white">
                Skill &amp; Proficiency <span className="text-red-600">*</span>
              </h3>
              {showErrors && fieldErrors.skills && (
                <p className="text-xs text-red-600">{fieldErrors.skills}</p>
              )}
            </div>

            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 flex-1">
                <select
                  className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand]"
                  value={selectedSkillId}
                  onChange={(e) => setSelectedSkillId(e.target.value ? Number(e.target.value) : "")}
                >
                  <option value="">Select skill</option>
                  {skills.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand]"
                  value={selectedProficiencyId}
                  onChange={(e) => setSelectedProficiencyId(e.target.value ? Number(e.target.value) : "")}
                >
                  <option value="">Select proficiency</option>
                  {proficiencies.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <div className="flex">
                  <button
                    type="button"
                    onClick={addSkillRow}
                    disabled={!selectedSkillId || !selectedProficiencyId}
                    className="w-full md:w-auto rounded-md bg-black px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 focus:outline-none"
                  >
                    Add
                  </button>
                </div>
              </div>

              <div className="md:ml-3">
                <button
                  type="button"
                  onClick={() => setSkillModalOpen(true)}
                  className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                >
                  + Add New Skill
                </button>
              </div>
            </div>

            {/* Selected skills */}
            {selectedSkills.length > 0 && (
              <div className="rounded-md border border-gray-200 dark:border-neutral-800 p-3">
                <p className="text-sm font-medium text-gray-900 dark:text-white mb-2">Selected Skills</p>
                <div className="flex flex-wrap gap-2">
                  {selectedSkills.map((row) => (
                    <span
                      key={row.skillId}
                      className="inline-flex items-center gap-2 rounded-full bg-gray-100 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 px-3 py-1 text-sm text-gray-800 dark:text-gray-100"
                    >
                      <span className="font-medium">{row.skillName}</span>
                      <span className="text-gray-600 dark:text-gray-300">— {row.proficiencyName}</span>
                      <button
                        type="button"
                        onClick={() => removeSkillRow(row.skillId)}
                        className="ml-1 rounded-full border border-gray-300 dark:border-neutral-700 px-2 py-0.5 text-xs hover:bg-gray-50 dark:hover:bg-neutral-700"
                        aria-label={`Remove ${row.skillName}`}
                        title="Remove"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        <div className="flex items-center justify-end pt-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => router.push("/users")}
              className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            >
              Cancel
            </button>
            <button
              type="submit"
              onClick={() => setShowErrors(true)}
              disabled={!canSubmit || submitting}
              className="rounded-md bg-black px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[--brand]"
            >
              {submitting ? "Creating…" : "Create Employee"}
            </button>
          </div>
        </div>
      </form>

      {/* New Skill Modal */}
      {skillModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/30"
            onClick={() => setSkillModalOpen(false)}
            aria-hidden
          />
          <div className="relative z-10 w-full max-w-md rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-lg">
            <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-3">Add New Skill</h3>
            <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">Skill name</label>
            <input
              autoFocus
              className="w-full rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 mb-4 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand]"
              value={newSkillName}
              onChange={(e) => setNewSkillName(e.target.value)}
              placeholder="e.g., Next.js"
            />
            <div className="flex justify-end gap-2">
              <button
                className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800 focus:outline-none focus-visible:ring-2"
                onClick={() => setSkillModalOpen(false)}
              >
                Cancel
              </button>
              <button
                className="rounded-md bg-black px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[--brand]"
                onClick={createNewSkill}
                disabled={!newSkillName.trim()}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Rank Modal */}
      {rankModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/30"
            onClick={() => setRankModalOpen(false)}
            aria-hidden
          />
          <div className="relative z-10 w-full max-w-md rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-lg">
            <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-3">Add New Rank</h3>
            <label className="block text-sm text-gray-700 dark:text-gray-300 mb-1">Level (number)</label>
            <input
              type="number"
              min={1}
              className="w-full rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 mb-4 text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand]"
              value={newRankLevel}
              onChange={(e) => setNewRankLevel(e.target.value === "" ? "" : Number(e.target.value))}
              placeholder="e.g., 101"
            />
            <div className="flex justify-end gap-2">
              <button
                className="rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-neutral-800 focus:outline-none focus-visible:ring-2"
                onClick={() => setRankModalOpen(false)}
              >
                Cancel
              </button>
              <button
                className="rounded-md bg-black border px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[--brand]"
                disabled={
                  newRankLevel === "" ||
                  !Number.isFinite(Number(newRankLevel)) ||
                  Number(newRankLevel) <= 0
                }
                onClick={createNewRank}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
