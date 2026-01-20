"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Filter, Search } from "lucide-react";

type ResponseRow = {
  id: number;
  createdAt: string;
  updatedAt: string;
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

const BRAND = "#3354A5";

export default function FormResponsesPage() {
  const [rows, setRows] = useState<ResponseRow[]>([]);
  const [loading, setLoading] = useState(true);

  // lightweight filters kept (form/client) so your API can still narrow results server-side
  const [clientId, setClientId] = useState<string>("");
  const [formId, setFormId] = useState<string>("");
  const [q, setQ] = useState<string>("");

  async function load() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (clientId) qs.set("clientId", clientId);
      if (formId) qs.set("formId", formId);
      const res = await fetch(`/api/form-responses?${qs.toString()}`, {
        cache: "no-store",
      });
      const data: ResponseRow[] = res.ok ? await res.json() : [];
      setRows(data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, formId]);

  // optional search over current payload (kept, but you can remove if not needed)
  const searched = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter((r) =>
      [
        r.client.name,
        r.client.email || "",
        r.form.name,
        r.section.name,
        r.question.text,
        r.answer.text || "",
        (r.answer.selectedOptionTexts || []).join(", "),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query)
    );
  }, [rows, q]);

  // -------- Group to Client × Form --------
  type Grouped = {
    key: string;
    clientId: number;
    clientName: string;
    clientEmail?: string | null;
    formId: number;
    formName: string;
    latestAt: string; // latest createdAt in the group
    count: number; // number of answers in this group
  };

  const grouped = useMemo<Grouped[]>(() => {
    const map = new Map<string, Grouped>();
    for (const r of searched) {
      const key = `${r.client.id}|${r.form.id}`;
      const existing = map.get(key);
      const latestAt =
        !existing ||
        new Date(r.createdAt).getTime() > new Date(existing.latestAt).getTime()
          ? r.createdAt
          : existing.latestAt;

      if (!existing) {
        map.set(key, {
          key,
          clientId: r.client.id,
          clientName: r.client.name,
          clientEmail: r.client.email,
          formId: r.form.id,
          formName: r.form.name,
          latestAt,
          count: 1,
        });
      } else {
        existing.latestAt = latestAt;
        existing.count += 1;
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.latestAt).getTime() - new Date(a.latestAt).getTime()
    );
  }, [searched]);

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">
          Form Responses
        </h1>
        <p className="mt-0.5 text-sm text-gray-500">
          Click See Response to see the full response.
        </p>
      </div>

      {/* Filters (kept minimal) */}
      <div
        className="rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4"
        style={{ ["--brand" as any]: BRAND }}
      >
        <div className="max-w-lg">
          <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">
            Search
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search anything..."
              className="w-full rounded-md border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 pl-9 pr-3 py-2 text-sm text-gray-900 dark:text-white outline-none focus-visible:ring-2 focus-visible:ring-[--brand] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-neutral-900"
            />
          </div>
        </div>
      </div>

      {/* Table: Date · Client · Form · See Response */}
      <div className="rounded-lg border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-[720px] w-full text-sm">
            <thead className="sticky top-0 z-10 bg-gray-50 dark:bg-neutral-800/60 border-b border-gray-200 dark:border-neutral-800 text-gray-700 dark:text-gray-300">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Date</th>
                <th className="px-4 py-3 text-left font-medium">Client</th>
                <th className="px-4 py-3 text-left font-medium">Form</th>
                <th className="px-4 py-3 text-left font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-neutral-800">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8">
                    <div className="space-y-3">
                      <div className="h-3 w-1/3 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
                      <div className="h-3 w-2/3 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
                      <div className="h-3 w-1/2 animate-pulse rounded bg-gray-200 dark:bg-neutral-800" />
                    </div>
                  </td>
                </tr>
              ) : grouped.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-8 text-center text-gray-500"
                  >
                    No responses found.
                  </td>
                </tr>
              ) : (
                grouped.map((g, idx) => {
                  const date = new Date(g.latestAt);
                  return (
                    <tr
                      key={g.key}
                      className={`transition-colors hover:bg-gray-100/70 dark:hover:bg-neutral-800 ${
                        idx % 2
                          ? "bg-gray-50 dark:bg-neutral-900/60"
                          : "bg-white dark:bg-neutral-900"
                      }`}
                    >
                      <td className="px-4 py-3 text-gray-700 dark:text-gray-200 whitespace-nowrap">
                        {date.toLocaleDateString()} {date.toLocaleTimeString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-900 dark:text-gray-100">
                          {g.clientName}
                        </div>
                        {g.clientEmail ? (
                          <div className="text-gray-500">{g.clientEmail}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-gray-700 dark:text-gray-200">
                        {g.formName}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={{
                            pathname: "/formResponses/view",
                            query: { clientId: g.clientId, formId: g.formId },
                          }}
                          className="inline-flex items-center rounded-md bg-black px-3 py-2 text-xs font-medium text-white hover:opacity-90"
                        >
                          See response
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
