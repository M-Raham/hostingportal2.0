"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";

type ResponseRow = {
  id: number;
  createdAt: string;
  client: { id: number; name: string; email?: string | null };
  form: { id: number; name: string };
  section: { id: number; name: string };
  question: { id: number; text: string };
  answer: {
    text?: string | null;
    selectedOptionIds?: number[];
    selectedOptionTexts?: string[];
  };
};

export default function ClientFormResponseView() {
  const search = useSearchParams();
  const router = useRouter();
  const clientId = search.get("clientId");
  const formId = search.get("formId");

  const [rows, setRows] = useState<ResponseRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!clientId || !formId) {
      router.replace("/form-responses");
      return;
    }
    (async () => {
      setLoading(true);
      try {
        const url = `/api/form-responses?clientId=${encodeURIComponent(
          clientId
        )}&formId=${encodeURIComponent(formId)}`;
        const res = await fetch(url, { cache: "no-store" });
        const data: ResponseRow[] = res.ok ? await res.json() : [];
        setRows(data);
      } finally {
        setLoading(false);
      }
    })();
  }, [clientId, formId, router]);

  // sort first, then group by section
  const ordered = useMemo(() => {
    return [...rows].sort((a, b) => {
      const s = a.section.name.localeCompare(b.section.name);
      if (s !== 0) return s;
      return a.id - b.id;
    });
  }, [rows]);

  const bySection = useMemo(() => {
    const map = new Map<string, ResponseRow[]>();
    for (const r of ordered) {
      const key = r.section.name || "General";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(r);
    }
    return map;
  }, [ordered]);

  const meta = rows[0];

  function toDisplayValue(r: ResponseRow) {
    const choice = r.answer.selectedOptionTexts?.length
      ? r.answer.selectedOptionTexts.join(", ")
      : null;
    return choice || r.answer.text || "";
  }

  function exportJSON() {
    const payload = ordered.map((r) => ({
      section: r.section.name,
      question: r.question.text,
      value: toDisplayValue(r),
    }));
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${meta?.form.name || "form"}_${
      meta?.client.name || "client"
    }.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="p-4 md:p-6">
      {/* Sticky page header */}
      <div className="sticky top-0 z-10 -mx-4 md:-mx-6 mb-6">
        <button
          onClick={() => router.back()}
          className="inline-flex items-center rounded-md border px-3 py-2 text-sm hover:bg-gray-50 dark:hover:bg-neutral-800"
        >
          Back
        </button>
      </div>

      {/* Meta card */}
      {meta && (
        <div className="mb-6 rounded-xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
          <div className="p-4 md:p-5 flex items-center gap-4">
            <div className="grid h-12 w-12 place-items-center rounded-full bg-gray-100 dark:bg-neutral-800 text-gray-700 dark:text-gray-200">
              {meta.client.name
                .split(" ")
                .map((t) => t[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="font-medium text-gray-900 dark:text-gray-100">
                {meta.client.name}
              </div>
              <div className="text-sm text-gray-500">
                {meta.form.name} • Submitted on{" "}
                {new Date(meta.createdAt).toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Form-style sections */}
      <div className="space-y-6">
        {loading ? (
          <div className="rounded-xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 space-y-4">
            <div className="h-4 w-1/4 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
            <div className="grid gap-4 md:grid-cols-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <div className="h-3 w-1/2 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
                  <div className="h-10 animate-pulse rounded-md bg-gray-200 dark:bg-neutral-800" />
                </div>
              ))}
            </div>
          </div>
        ) : ordered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 dark:border-neutral-800 p-10 text-center text-gray-500">
            No responses found for this client/form.
          </div>
        ) : (
          Array.from(bySection.entries()).map(([sectionName, list]) => (
            <section
              key={sectionName}
              className="rounded-xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
            >
              <header className="px-4 md:px-5 py-3 border-b border-gray-100 dark:border-neutral-800">
                <h2 className="text-sm font-semibold tracking-wide uppercase text-gray-600 dark:text-gray-300">
                  {sectionName}
                </h2>
              </header>

              <div className="p-4 md:p-5">
                <div className="grid gap-4 md:grid-cols-2">
                  {list.map((r) => {
                    const value = toDisplayValue(r);
                    const isLong = value.includes("\n") || value.length > 120;

                    // If multi-select, show chips; else show disabled input/textarea
                    const hasChips =
                      r.answer.selectedOptionTexts &&
                      r.answer.selectedOptionTexts.length > 1;

                    return (
                      <div key={r.id} className="space-y-1.5">
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-200">
                          {r.question.text}
                        </label>

                        {hasChips ? (
                          <div className="flex flex-wrap gap-1.5 rounded-md border border-gray-200 dark:border-neutral-800 bg-gray-50 dark:bg-neutral-950 p-2">
                            {r.answer.selectedOptionTexts!.map((t, i) => (
                              <span
                                key={i}
                                className="inline-flex items-center rounded-full px-2.5 py-1 text-xs border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        ) : isLong ? (
                          <textarea
                            className="block w-full min-h-[84px] resize-y rounded-md border border-gray-200 dark:border-neutral-800 bg-gray-50 dark:bg-neutral-950 px-3 py-2 text-sm text-gray-900 dark:text-gray-100"
                            value={value}
                            readOnly
                          />
                        ) : (
                          <input
                            className="block w-full h-10 rounded-md border border-gray-200 dark:border-neutral-800 bg-gray-50 dark:bg-neutral-950 px-3 text-sm text-gray-900 dark:text-gray-100"
                            value={value || "—"}
                            readOnly
                          />
                        )}

                        {/* subtle help text */}
                        <p className="text-xs text-gray-500">
                          {value ? "Answered" : "No answer"}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
