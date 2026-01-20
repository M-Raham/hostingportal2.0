// src/app/client/dashboard/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { Loader2, AlertCircle, CheckCircle2 } from "lucide-react";

type FormListItem = {
  id: number;
  name: string;
  isGlobal: boolean;
  status: "NOT_STARTED" | "DRAFT" | "SUBMITTED" | string;
  lastUpdated?: string;
};

type Package = {
  id: number;
  name: string;
  categoryName: string;
  status:
    | "NOT_STARTED"
    | "IN_PROGRESS"
    | "UNDER_REVIEW"
    | "SENT_TO_CLIENT"
    | "COMPLETED";
  amountPaid: string;
  expectedAmount: string;
  hosting: boolean;
  domain: string | null;
  hostingStart: string | null;
  hostingEnd: string | null;
  createdAt: string;
};

export default function ClientDashboardPage() {
  const { data: session, status } = useSession();
  const [forms, setForms] = useState<FormListItem[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [loading, setLoading] = useState(true);
  const [packagesLoading, setPackagesLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/client/forms", { cache: "no-store" });
        if (res.ok) setForms(await res.json());
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const pkgRes = await fetch("/api/client/packages", {
          cache: "no-store",
        });
        if (pkgRes.ok) {
          setPackages(await pkgRes.json());
        }
      } catch (error) {
        console.error("Error fetching packages:", error);
      } finally {
        setPackagesLoading(false);
      }
    })();
  }, []);

  const total = forms.length;
  const completed = forms.filter(
    (f) => (f.status || "").toUpperCase() === "SUBMITTED"
  ).length;
  const incomplete = total - completed;

  const progressPct = useMemo(() => {
    return total > 0 ? Math.round((completed / total) * 100) : 0;
  }, [completed, total]);

  const allFormsComplete = total > 0 && completed === total;
  const hasIncompleteForms = incomplete > 0;

  const getStatusColor = (status: Package["status"]) => {
    const colors: Record<string, string> = {
      NOT_STARTED: "bg-gray-100 text-gray-700 border-gray-300",
      IN_PROGRESS: "bg-yellow-100 text-yellow-700 border-yellow-300",
      UNDER_REVIEW: "bg-blue-100 text-blue-700 border-blue-300",
      SENT_TO_CLIENT: "bg-purple-100 text-purple-700 border-purple-300",
      COMPLETED: "bg-green-100 text-green-700 border-green-300",
    };
    return colors[status] || "bg-gray-100 text-gray-700 border-gray-300";
  };

  const getStatusLabel = (status: Package["status"]) => {
    return status
      .split("_")
      .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
      .join(" ");
  };

  if (loading || status === "loading") {
    return (
      <div className="flex items-center justify-center h-[70vh] text-gray-500">
        <Loader2 className="h-5 w-5 animate-spin mr-2" />
        Loading dashboard...
      </div>
    );
  }

  const clientName =
    (session?.user as any)?.name ||
    (session?.user as any)?.fullName ||
    (session?.user as any)?.email?.split("@")[0] ||
    "Client";

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Greeting */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">
          Welcome back, {clientName} 👋
        </h1>
        <p className="text-gray-500 mt-1">
          Here's an overview of your progress
        </p>
      </div>

      {/* Progress Card */}
      <div
        className={`rounded-xl p-6 shadow-sm border ${
          allFormsComplete
            ? "bg-green-50 border-green-200"
            : hasIncompleteForms
            ? "bg-orange-50 border-orange-200"
            : "bg-gray-50 border-gray-200"
        }`}
        style={{
          backgroundColor: allFormsComplete
            ? "rgba(34, 197, 94, 0.1)"
            : hasIncompleteForms
            ? "rgba(249, 115, 22, 0.1)"
            : "rgba(0, 0, 0, 0.05)",
        }}
      >
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              Form Completion Status
            </h2>
            <p className="text-sm text-gray-600 mt-1">
              {allFormsComplete ? (
                <span className="flex items-center gap-1.5 text-green-700">
                  <CheckCircle2 className="h-4 w-4" />
                  All forms completed! Great job.
                </span>
              ) : hasIncompleteForms ? (
                <span className="flex items-center gap-1.5 text-orange-700 font-medium">
                  <AlertCircle className="h-4 w-4" />
                  {incomplete} form{incomplete > 1 ? "s" : ""} incomplete -
                  Please complete all forms
                </span>
              ) : (
                "No forms assigned yet"
              )}
            </p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold text-gray-900">
              {completed}/{total}
            </div>
            <div className="text-xs text-gray-500">Forms</div>
          </div>
        </div>

        {/* Horizontal Progress Bar */}
        {total > 0 && (
          <div className="space-y-2">
            <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  allFormsComplete ? "bg-green-500" : "bg-orange-500"
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex justify-between text-xs text-gray-600">
              <span>{progressPct}% Complete</span>
              <span>{incomplete} remaining</span>
            </div>
          </div>
        )}
      </div>

      {/* Packages Section */}
      <div>
        <h2 className="text-xl font-semibold mb-4 text-gray-900">
          Your Packages
        </h2>
        {packagesLoading ? (
          <div className="flex items-center justify-center py-12 bg-gray-50 rounded-lg border border-gray-200">
            <Loader2 className="h-5 w-5 animate-spin mr-2 text-gray-400" />
            <span className="text-gray-500">Loading packages...</span>
          </div>
        ) : packages.length === 0 ? (
          <div className="text-center py-12 bg-gray-50 rounded-lg border border-gray-200">
            <p className="text-gray-500">No packages available</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {packages.map((pkg) => (
              <div
                key={pkg.id}
                className="p-5 border border-gray-200 rounded-lg bg-white hover:shadow-md transition-all hover:border-gray-300"
              >
                <div className="space-y-3">
                  {/* Header with Status */}
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h3 className="font-semibold text-gray-900 text-lg mb-1">
                        {pkg.name}
                      </h3>
                      <p className="text-xs text-gray-500">
                        {pkg.categoryName}
                      </p>
                    </div>
                  </div>

                  {/* Status */}
                  <div className="pt-3 border-t border-gray-100">
                    <div className="flex items-center justify-between">
                      <h1 className="text-xs text-gray-500">Status</h1>
                      <div>
                        <span
                          className={`text-xs font-medium px-2.5 py-1 rounded-full border whitespace-nowrap ${getStatusColor(
                            pkg.status
                          )}`}
                        >
                          {getStatusLabel(pkg.status)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Hosting Info */}
                  {pkg.hosting && (
                    <div className="pt-3 border-t border-gray-100">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded border border-blue-200">
                          Hosting Active
                        </span>
                      </div>
                      {pkg.domain && (
                        <p className="text-xs text-gray-600">
                          Domain:{" "}
                          <span className="font-medium">{pkg.domain}</span>
                        </p>
                      )}
                      {pkg.hostingEnd && (
                        <p className="text-xs text-gray-500 mt-1">
                          Valid until{" "}
                          {new Date(pkg.hostingEnd).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Forms Section - Collapsed/Minimal */}
      {forms.length > 0 && (
        <div>
          <h2 className="text-xl font-semibold mb-4 text-gray-900">
            Form Details
          </h2>
          <div className="bg-white border border-gray-200 rounded-lg divide-y divide-gray-100">
            {forms.map((form) => {
              const isDone = (form.status || "").toUpperCase() === "SUBMITTED";
              return (
                <div
                  key={form.id}
                  className="p-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    {isDone ? (
                      <CheckCircle2 className="h-5 w-5 text-green-600 flex-shrink-0" />
                    ) : (
                      <div className="h-5 w-5 rounded-full border-2 border-orange-400 flex-shrink-0" />
                    )}
                    <div>
                      <h3 className="font-medium text-gray-900">{form.name}</h3>
                      {form.lastUpdated && (
                        <p className="text-xs text-gray-500 mt-0.5">
                          Updated{" "}
                          {new Date(form.lastUpdated).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-xs font-medium px-2.5 py-1 rounded ${
                        isDone
                          ? "bg-green-50 text-green-700"
                          : "bg-orange-50 text-orange-700"
                      }`}
                    >
                      {isDone ? "Completed" : "Incomplete"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
