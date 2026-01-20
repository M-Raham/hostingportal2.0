"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import * as React from "react";
import { canSeeTabAny } from "@/lib/perm-client";

const ME_PERMS_URL = "/api/me/permissions";

type Props = {
  basePath?: string;
  type: "ADMIN" | "EMPLOYEE" | "CLIENT";
  roleName?: string | null;
};

type MenuItem = { label: string; href: string };
type ApiShape = { permissions?: string[] };

const TOPLEVEL_RESOURCES = new Set([
  "roles",
  "users",
  "clients",
  "packages",
  "forms",
  "form_responses",
  "teams",
  "organizations",
]);

const RESOURCE_CATALOG: Record<
  string,
  { label: string; href: (args: { type: Props["type"]; roleSlug: string }) => string }
> = {
  roles: { label: "Roles", href: () => "/roles" },
  users: { label: "Users", href: () => "/users" },
  clients: { label: "Clients", href: () => "/clients" },
  packages: { label: "Packages", href: () => "/packages" },
  forms: { label: "Forms", href: () => "/forms" },
  form_responses: { label: "Forms Response", href: () => "/formResponses" },
  teams: { label: "Teams", href: () => "/teams" },
  organizations: { label: "Organizations", href: () => "/organizations" },
};

function cx(...c: Array<string | false | null | undefined>) {
  return c.filter(Boolean).join(" ");
}

function SkeletonItem({ width = "w-full" }: { width?: string }) {
  return (
    <div
      className={cx("h-9 rounded bg-gray-100 animate-pulse", width, "border border-gray-200/60")}
      aria-hidden="true"
    />
  );
}

export default function ConsoleSidebar({ basePath = "", type, roleName }: Props) {
  const pathname = usePathname();

  // 🔒 Ensure SSR and first client render match
  const [hydrated, setHydrated] = React.useState(false);
  React.useEffect(() => setHydrated(true), []);

  const [perms, setPerms] = React.useState<string[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(ME_PERMS_URL, { cache: "no-store" });
        if (!res.ok) throw new Error(`Permissions load failed (${res.status})`);
        const data = (await res.json()) as ApiShape;
        if (!alive) return;
        setPerms(data.permissions ?? []);
      } catch (e: any) {
        if (!alive) return;
        setPerms([]);
        setError(e?.message ?? "Failed to load permissions");
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const roleSlug =
    (roleName ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-") || "employee";

  const items: MenuItem[] = React.useMemo(() => {
    const out: MenuItem[] = [];

    out.push({
      label: "Dashboard",
      href:
        type === "EMPLOYEE" ? `/employee/${roleSlug}` : type === "CLIENT" ? "/client" : "/dashboard",
    });

    if (type === "CLIENT") {
      out.push({ label: "Forms", href: "/client/forms" });
      out.push({ label: "Market Place", href: "/client/marketplace" });
      return out;
    }

    for (const res of Object.keys(RESOURCE_CATALOG)) {
      if (!TOPLEVEL_RESOURCES.has(res)) continue;
      if (canSeeTabAny(perms, res)) {
        const { label, href } = RESOURCE_CATALOG[res];
        out.push({ label, href: href({ type, roleSlug }) });
      }
    }
    return out;
  }, [type, roleSlug, perms]);

  const renderSkeletonNav = () => (
    <div className="space-y-1" aria-busy="true" aria-live="polite">
      <SkeletonItem width="w-2/3" />
      <SkeletonItem width="w-4/5" />
      <SkeletonItem width="w-3/4" />
      <SkeletonItem width="w-5/6" />
      <SkeletonItem width="w-2/3" />
      <span className="sr-only">Loading navigation…</span>
    </div>
  );

  // ✅ Server + first client paint: skeletons. After hydration: switch based on loading.
  const showSkeleton = !hydrated || loading;

  return (
    <aside className="w-64 bg-white h-[calc(100vh-4rem)] border-r border-gray-200 p-4 flex flex-col">
      <nav className="space-y-1">
        {showSkeleton
          ? renderSkeletonNav()
          : items.map((item) => {
              const fullHref = item.href.startsWith("/") ? item.href : `${basePath}${item.href}`;
              const isDashboard = item.label === "Dashboard";
              const active =
                pathname === fullHref || (!isDashboard && pathname.startsWith(fullHref + "/"));
              return (
                <Link
                  key={item.href}
                  href={fullHref}
                  className={cx(
                    "block rounded px-3 py-2",
                    active ? "bg-gray-100 font-medium text-gray-900" : "text-gray-700 hover:bg-gray-100"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}

        {!showSkeleton && items.length <= 1 && (
          <div className="rounded border border-dashed border-gray-300 p-3 text-sm text-gray-500">
            No sections available for your permissions.
          </div>
        )}
      </nav>

      {error && !showSkeleton && (
        <div className="mt-3 text-[11px] text-red-500">Permissions error: {error}</div>
      )}

      <div className="mt-auto pt-4">
        <button
          onClick={async () => {
            try {
              await fetch("/api/auth/signout", { method: "POST" }).catch(() => {});
              const m = await import("next-auth/react");
              await m.signOut({ redirect: true, callbackUrl: "/login?debug=1" });
            } catch (e) {
              console.error("[Logout] error", e);
            }
          }}
          className="w-full rounded-md border px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
          disabled={showSkeleton}
        >
          Logout
        </button>
      </div>
    </aside>
  );
}
