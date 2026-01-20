// app/client/forms/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Save, Search, X, Settings2 } from "lucide-react";
import { toast } from "sonner";

/* ---------------- Utility ---------------- */
function cx(...cls: (string | false | null | undefined)[]) {
  return cls.filter(Boolean).join(" ");
}

/* ---------------- Reusable UI (same style system) ---------------- */
const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: "primary" | "ghost" | "danger" | "soft";
  }
> = ({ className, variant = "primary", ...props }) => (
  <button
    className={cx(
      "inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-sm font-medium shadow-sm transition-all",
      variant === "primary" &&
        "bg-black text-white hover:bg-neutral-800 disabled:opacity-60 disabled:hover:bg-black",
      variant === "ghost" &&
        "bg-transparent text-neutral-700 hover:bg-neutral-100 disabled:opacity-60",
      variant === "danger" &&
        "bg-red-600 text-white hover:bg-red-700 disabled:opacity-60 disabled:hover:bg-red-600",
      variant === "soft" &&
        "bg-neutral-100 text-neutral-800 hover:bg-neutral-200 disabled:opacity-60",
      className
    )}
    {...props}
  />
);

const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({
  className,
  ...props
}) => (
  <input
    {...props}
    className={cx(
      "w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black disabled:bg-neutral-100 disabled:text-neutral-500",
      className
    )}
  />
);

const Textarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({
  className,
  ...props
}) => (
  <textarea
    {...props}
    className={cx(
      "w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black disabled:bg-neutral-100 disabled:text-neutral-500",
      className
    )}
  />
);

const Card: React.FC<{
  title?: string;
  right?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}> = ({ title, right, className, children }) => (
  <div
    className={cx(
      "rounded-2xl border border-neutral-200 bg-white shadow-sm",
      className
    )}
  >
    {(title || right) && (
      <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
        <h3 className="text-sm font-semibold text-neutral-800">{title}</h3>
        {right}
      </div>
    )}
    <div className="p-4">{children}</div>
  </div>
);

/* ---------- List item type ---------- */
type FormListItem = {
  id: number;
  name: string;
  isGlobal: boolean;
  status: string;
  lastUpdated?: string;
};

/* ---------- API payload for a single form ---------- */
type ApiOption = {
  id: number;
  text?: string | null;
  label?: string | null;
  name?: string | null;
  color?: string | null;
  optionType?: "TEXT" | "URL" | string | null;
};

type ApiQuestion = {
  id: number;
  name: string;
  responseType: string;
  allowMultipleOptions: boolean;
  questionTypeId: number;
  options: ApiOption[];
};

type ApiQuestionType = {
  id: number;
  name: string;
  formId: number;
  questions: ApiQuestion[];
};

type ApiPayload = {
  form: {
    id: number;
    name: string;
    questionTypes: ApiQuestionType[];
  };
  answers: Record<
    number,
    {
      text?: string | null;
      selectedOptions?: number[];
    }
  >;
};

type PostAnswer = {
  questionId: number;
  text?: string | null;
  selectedOptions?: number[];
};

/* ================= Page ================= */
export default function ClientFormsUnifiedPage() {
  // left panel
  const [forms, setForms] = useState<FormListItem[]>([]);
  const [formsLoading, setFormsLoading] = useState(true);
  const [query, setQuery] = useState("");

  // right panel
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [data, setData] = useState<ApiPayload | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // local responses
  const [responses, setResponses] = useState<
    Record<number, { text?: string | null; selectedOptions?: number[] }>
  >({});

  /* ---------- load list ---------- */
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setFormsLoading(true);
        const res = await fetch("/api/client/forms");
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j?.error || "Failed to load forms");
        }
        const items: FormListItem[] = await res.json();
        if (!alive) return;
        setForms(items);
        if (!selectedId && items.length) setSelectedId(items[0].id);
      } catch (e: any) {
        if (!alive) return;
        toast.error(e?.message || "Failed to load forms");
      } finally {
        if (alive) setFormsLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- load selected form ---------- */
  useEffect(() => {
    if (!selectedId) return;
    let alive = true;
    (async () => {
      try {
        setFormLoading(true);
        setNotice(null);
        const res = await fetch(`/api/client/forms/${selectedId}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j?.error || "Failed to load form");
        }
        const j: ApiPayload = await res.json();
        if (!alive) return;
        setData(j);
        setResponses(j.answers || {});
      } catch (e: any) {
        if (!alive) return;
        setData(null);
        setResponses({});
        const msg = e?.message || "Failed to load form";
        setNotice(msg);
        toast.error(msg);
      } finally {
        if (alive) setFormLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [selectedId]);

  /* ---------- helpers ---------- */
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return forms;
    return forms.filter((f) => f.name.toLowerCase().includes(q));
  }, [forms, query]);

  const formatStatus = (status: string) => {
    const s = (status || "").replace(/_/g, " ").toLowerCase();
    return s.charAt(0).toUpperCase() + s.slice(1);
  };

  const allQuestions = useMemo<ApiQuestion[]>(() => {
    if (!data?.form) return [];
    return data.form.questionTypes.flatMap((qt) => qt.questions || []);
  }, [data]);

  const totalQuestions = allQuestions.length;

  const answeredCount = useMemo(() => {
    return allQuestions.reduce((acc, q) => {
      const r = responses[q.id];
      const hasText = !!(r?.text && r.text.trim() !== "");
      const hasOpts = !!(r?.selectedOptions && r.selectedOptions.length > 0);
      return acc + (hasText || hasOpts ? 1 : 0);
    }, 0);
  }, [allQuestions, responses]);

  const progressPct = totalQuestions
    ? Math.round((answeredCount / totalQuestions) * 100)
    : 0;

  function setText(qid: number, value: string) {
    setResponses((prev) => ({
      ...prev,
      [qid]: { ...(prev[qid] || {}), text: value },
    }));
  }

  function setSingle(qid: number, optId: number) {
    setResponses((prev) => ({
      ...prev,
      [qid]: { ...(prev[qid] || {}), selectedOptions: [optId] },
    }));
  }

  function toggleMulti(qid: number, optId: number) {
    setResponses((prev) => {
      const curr = prev[qid]?.selectedOptions || [];
      const next = curr.includes(optId)
        ? curr.filter((x) => x !== optId)
        : [...curr, optId];
      return {
        ...prev,
        [qid]: { ...(prev[qid] || {}), selectedOptions: next },
      };
    });
  }

  const isOptionQuestion = (q: ApiQuestion) => {
    const t = (q.responseType || "TEXT").toUpperCase();
    return (
      t.includes("OPTION") ||
      t === "OPTION" ||
      t === "MULTI_OPTION" ||
      (q.options?.length ?? 0) > 0
    );
  };

  const isAnswered = (q: ApiQuestion) => {
    if (isOptionQuestion(q)) {
      const len = responses[q.id]?.selectedOptions?.length ?? 0;
      return len > 0; // at least one option selected
    }
    const v = responses[q.id]?.text;
    if (v === null || v === undefined) return false;
    return String(v).trim() !== "";
  };

  const allAnswered = data?.form ? allQuestions.every(isAnswered) : false;
  const remaining = data?.form
    ? allQuestions.filter((q) => !isAnswered(q)).length
    : 0;

  async function handleSave() {
    if (!data?.form) return;

    // Guard: block if any question is incomplete
    if (!allAnswered) {
      const msg =
        remaining > 0
          ? `Please complete all fields (${remaining} left) before saving.`
          : "Please complete all fields before saving.";
      setNotice(msg);
      toast.error(msg);
      return;
    }

    setSaving(true);
    setNotice(null);
    const t = toast.loading("Saving your answers…");
    try {
      const answers: PostAnswer[] = allQuestions.map((q) => {
        const r = responses[q.id] || {};
        const type = q.responseType?.toUpperCase?.() || "TEXT";
        const isOptionType =
          type.includes("OPTION") ||
          type === "OPTION" ||
          type === "MULTI_OPTION";

        const payload: PostAnswer = { questionId: q.id };
        if (isOptionType || q.options?.length) {
          payload.selectedOptions = r.selectedOptions ?? [];
          payload.text = null;
        } else {
          payload.text = (r.text ?? "") as string;
        }
        return payload;
      });

      const res = await fetch(`/api/client/forms/${data.form.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }),
      });

      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || "Failed to save");
      }

      const successMsg = "Saved successfully.";
      setNotice(successMsg);
      toast.success(successMsg);
    } catch (e: any) {
      const errMsg = e?.message || "Failed to save";
      setNotice(errMsg);
      toast.error(errMsg);
    } finally {
      toast.dismiss(t);
      setSaving(false);
    }
  }

  /* ================= UI ================= */
  return (
    <div className="min-h-screen bg-neutral-50">
      {/* Sticky header (mirrors admin) */}
      <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-black text-white">
              <Settings2 className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-neutral-900">
                My Forms
              </h1>
              <p className="text-xs text-neutral-500">
                Choose a form and fill it out on the right.
              </p>
            </div>
          </div>

          {/* Progress + Save when a form is loaded */}
          {data?.form && (
            <div className="flex items-center gap-3">
              <div className="w-48">
                <div className="mb-1 flex items-center justify-between text-xs text-neutral-500">
                  <span>Progress</span>
                  <span>
                    {answeredCount}/{totalQuestions} ({progressPct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded bg-neutral-200">
                  <div
                    className="h-full bg-black transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 md:grid-cols-12">
        {/* Left: list */}
        <section className="space-y-3 md:col-span-4">
          <Card title="Available Forms">
            <div className="mb-3 flex items-center gap-2">
              <div className="relative w-full">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <Input
                  placeholder="Search forms"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
              {query && (
                <Button variant="ghost" onClick={() => setQuery("")}>
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>

            <div className="max-h-[60vh] space-y-2 overflow-auto pr-1">
              {formsLoading && forms.length === 0 && (
                <div className="text-sm text-neutral-500">Loading…</div>
              )}

              {filtered.map((f) => {
                const active = selectedId === f.id;
                return (
                  <div
                    key={f.id}
                    className={cx(
                      "flex items-start justify-between rounded-xl border px-3 py-2",
                      active
                        ? "border-black bg-black/5"
                        : "border-neutral-200 hover:bg-neutral-50"
                    )}
                  >
                    <button
                      className="flex-1 text-left"
                      onClick={() => setSelectedId(f.id)}
                    >
                      <div className="text-sm font-medium text-neutral-800">
                        {f.name}
                      </div>
                      <div className="text-[11px] text-neutral-500">
                        {formatStatus(f.status)}
                      </div>
                      {f.lastUpdated && (
                        <div className="mt-1 text-[11px] text-neutral-400">
                          Updated {new Date(f.lastUpdated).toLocaleDateString()}
                        </div>
                      )}
                    </button>
                  </div>
                );
              })}

              {!formsLoading && filtered.length === 0 && (
                <div className="text-sm text-neutral-500">No forms found.</div>
              )}
            </div>
          </Card>
        </section>

        {/* Right: fill area */}
        <section className="space-y-4 md:col-span-8">
          <Card
            title={
              data?.form
                ? data.form.name
                : selectedId
                ? "Loading…"
                : "Select a form"
            }
            right={
              data?.form ? (
                <div className="flex items-center gap-3">
                  {!allAnswered && (
                    <span className="text-xs text-neutral-500">
                      {remaining} required {remaining === 1 ? "field" : "fields"} left
                    </span>
                  )}
                  <Button
                    variant="primary"
                    onClick={handleSave}
                    disabled={saving || !allAnswered}
                    aria-disabled={saving || !allAnswered}
                    title={
                      !allAnswered ? "Please complete all fields first" : "Save"
                    }
                  >
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save
                  </Button>
                </div>
              ) : null
            }
          >
            {/* Load state */}
            {formLoading && (
              <div className="flex items-center gap-2 text-sm text-neutral-600">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading form…
              </div>
            )}

            {/* Notice */}
            {notice && !formLoading && (
              <div className="mb-4 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-800">
                {notice}
              </div>
            )}

            {/* Empty state */}
            {!formLoading && !data?.form && (
              <div className="text-sm text-neutral-500">
                Choose a form from the left.
              </div>
            )}

            {/* Sections & Questions */}
            {!formLoading && data?.form && (
              <div className="space-y-6">
                {data.form.questionTypes.map((group) => (
                  <div
                    key={group.id}
                    className="rounded-2xl border border-neutral-100 bg-neutral-50"
                  >
                    <div className="border-b border-neutral-100 px-4 py-3">
                      <h2 className="text-sm font-semibold text-neutral-800">
                        {group.name}
                      </h2>
                    </div>

                    <div className="space-y-6 p-4">
                      {group.questions.map((q) => (
                        <QuestionField
                          key={q.id}
                          q={q}
                          value={responses[q.id]}
                          onText={(v) => setText(q.id, v)}
                          onSingle={(optId) => setSingle(q.id, optId)}
                          onToggle={(optId) => toggleMulti(q.id, optId)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </section>
      </main>
    </div>
  );
}

/* ================= Field Renderer (styled like admin) ================= */
function QuestionField({
  q,
  value,
  onText,
  onSingle,
  onToggle,
}: {
  q: ApiQuestion;
  value?: { text?: string | null; selectedOptions?: number[] };
  onText: (val: string) => void;
  onSingle: (optionId: number) => void;
  onToggle: (optionId: number) => void;
}) {
  const type = (q.responseType || "TEXT").toUpperCase();
  const multiple = !!q.allowMultipleOptions;
  const opts = q.options || [];

  // text-like
  if (
    type === "TEXT" ||
    type === "NUMBER" ||
    type === "DATE" ||
    type === "TEXTAREA"
  ) {
    return (
      <div className="space-y-2">
        <span className="text-xs font-medium text-neutral-600">{q.name}</span>
        {type === "TEXTAREA" ? (
          <Textarea
            rows={4}
            value={value?.text ?? ""}
            onChange={(e) => onText(e.target.value)}
          />
        ) : (
          <Input
            type={
              type === "NUMBER" ? "number" : type === "DATE" ? "date" : "text"
            }
            value={value?.text ?? ""}
            onChange={(e) => onText(e.target.value)}
          />
        )}
      </div>
    );
  }

  // options (single/multi)
  if (type.includes("OPTION") || opts.length) {
    return (
      <div className="space-y-2">
        <span className="text-xs font-medium text-neutral-600">{q.name}</span>
        <div className="flex flex-wrap gap-2">
          {opts.map((opt) => {
            // Prefer opt.text, then label/name
            const label =
              (opt.text ?? undefined) ??
              (opt.label ?? undefined) ??
              (opt.name ?? undefined) ??
              `Option ${opt.id}`;
            const selected = (value?.selectedOptions || []).includes(opt.id);
            const base =
              "inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition";
            const active = selected
              ? "border-black bg-black/5"
              : "border-neutral-200 hover:bg-neutral-100";

            if (multiple) {
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onToggle(opt.id)}
                  className={cx(base, active)}
                  aria-pressed={selected}
                >
                  {opt.color ? (
                    <span
                      className="inline-block h-4 w-4 rounded"
                      style={{ background: opt.color }}
                    />
                  ) : null}
                  <span>{label}</span>
                </button>
              );
            }
            // single
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSingle(opt.id)}
                className={cx(base, active)}
                aria-pressed={selected}
              >
                {opt.color ? (
                  <span
                    className="inline-block h-4 w-4 rounded"
                    style={{ background: opt.color }}
                  />
                ) : null}
                <span>{label}</span>
              </button>
            );
          })}
          {opts.length === 0 && (
            <div className="text-sm text-neutral-500">
              No options configured for this question.
            </div>
          )}
        </div>
      </div>
    );
  }

  // fallback
  return (
    <div className="space-y-2">
      <span className="text-xs font-medium text-neutral-600">{q.name}</span>
      <Input
        type="text"
        value={value?.text ?? ""}
        onChange={(e) => onText(e.target.value)}
      />
    </div>
  );
}
