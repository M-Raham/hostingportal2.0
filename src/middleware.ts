// app/middleware.ts
import { NextResponse, NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

/* ---------- helpers ---------- */
const norm = (x: string) => (x || "").trim();

/** Camel/kebab/space -> snake_case (lowercased) */
const snake = (x: string) =>
  norm(x)
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2") // split camelCase & PascalCase
    .replace(/[^A-Za-z0-9]+/g, "_") // kebab/space -> _
    .replace(/^_+|_+$/g, "") // trim _
    .replace(/_{2,}/g, "_") // collapse __
    .toLowerCase();

const canonResource = (r: string) => snake(r);
const actionKey = (resource: string, action: string) =>
  `${canonResource(resource)}_${String(action).toLowerCase()}`;

type Action = "view" | "create" | "update" | "delete" | "any";

const METHOD_TO_ACTION = {
  GET: "view",
  POST: "create",
  PUT: "update",
  PATCH: "update",
  DELETE: "delete",
} as const;

const PUBLIC_API_PREFIXES = ["/api/auth", "/api/me/permissions", "/api/debug"];
const PUBLIC_PAGES = ["/", "/login", "/403", "/404"];
const ALWAYS_ACCESSIBLE = ["/dashboard"];
const EMPLOYEE_ROUTE_PREFIX = "/employee/";
const CLIENT_ROUTE_PREFIX = "/client/";

/* ---------- utility ---------- */
function cleanPath(pathname: string) {
  const base = pathname.split("?")[0].split("#")[0];
  let p = base.replace(/\/{2,}/g, "/");
  if (p.length > 1) p = p.replace(/\/+$/, "");
  return p;
}

// Strip Next.js route groups like /(console)/
function stripRouteGroups(pathname: string) {
  return pathname
    .split("/")
    .filter((seg) => seg && !(seg.startsWith("(") && seg.endsWith(")")))
    .join("/")
    .replace(/^/, "/");
}

function hasPerm(
  perms: string[],
  resource: string,
  action: Exclude<Action, "any">
) {
  return perms.includes(actionKey(resource, action));
}

function hasAnyPerm(perms: string[], resource: string) {
  return (["view", "create", "update", "delete"] as const).some((a) =>
    hasPerm(perms, resource, a)
  );
}

/**
 * Derives canonical RBAC resource & action key from pathname.
 * Example:
 *   /users/new      -> users:create
 *   /users/123/edit -> users:update
 *   /users          -> users:any
 */
function derivePageRule(pathname: string): {
  resource?: string;
  action?: Action;
} {
  const p = stripRouteGroups(cleanPath(pathname));
  const parts = p.split("/").filter(Boolean);
  if (parts.length === 0) return {};

  const [root, seg2, seg3] = parts;
  const resource = canonResource(root);

  if (seg2 === "new" || seg2 === "add") return { resource, action: "create" };
  if (seg3 === "edit") return { resource, action: "update" };
  if (seg2 && !seg3) return { resource, action: "view" };
  if (!seg2) return { resource, action: "any" };
  return { resource, action: "any" };
}

/* ---------- redirect helpers ---------- */
function firstPermittedPath(
  perms: string[],
  userType?: string,
  roleName?: string
) {
  if (userType === "EMPLOYEE" && roleName)
    return `/employee/${roleName.toLowerCase()}`;
  if (userType === "CLIENT") return "/client";
  return "/dashboard";
}

/* ---------- main middleware ---------- */
export async function middleware(req: NextRequest) {
  const path = cleanPath(req.nextUrl.pathname);

  // ── API GUARDS ────────────────────────────────
  if (path.startsWith("/api/")) {
    if (PUBLIC_API_PREFIXES.some((p) => path.startsWith(p))) {
      return NextResponse.next();
    }

    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
    if (!token) {
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const userType = (token as any).type as
      | "ADMIN"
      | "EMPLOYEE"
      | "CLIENT"
      | undefined;
    const perms: string[] = (token as any).perms || [];

    // 1️⃣ Client-only API routes
    if (path.startsWith("/api/client/")) {
      if (userType === "CLIENT") return NextResponse.next();
      return NextResponse.json(
        { ok: false, error: "Forbidden - Clients only" },
        { status: 403 }
      );
    }

    // 2️⃣ Staff API routes — only ADMIN/EMPLOYEE
    if (userType !== "ADMIN" && userType !== "EMPLOYEE") {
      return NextResponse.json(
        { ok: false, error: "Forbidden - Staff only" },
        { status: 403 }
      );
    }

    // Derive resource/action from path & method
    const seg = path.split("/")[2];
    const resource = seg ? canonResource(seg) : undefined;
    if (!resource) {
      return NextResponse.json(
        { ok: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    const method = req.method.toUpperCase() as keyof typeof METHOD_TO_ACTION;
    const action = METHOD_TO_ACTION[method];
    if (!action) {
      return NextResponse.json(
        { ok: false, error: "Method Not Allowed" },
        { status: 405 }
      );
    }

    // Permission check
    if (!hasPerm(perms, resource, action)) {
      return NextResponse.json(
        { ok: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    return NextResponse.next();
  }

  // ── PAGE GUARDS ────────────────────────────────
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });

  // Redirect logged-in user away from /login
  if (token && path === "/login") {
    const userType = (token as any).type as string | undefined;
    const roleName = (token as any).roleName as string | undefined;
    const url = req.nextUrl.clone();
    url.pathname = firstPermittedPath([], userType, roleName);
    url.search = "";
    return NextResponse.redirect(url);
  }

  // Public pages
  if (PUBLIC_PAGES.includes(path)) return NextResponse.next();

  // Require login for all other routes
  if (!token) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }

  const userType = (token as any).type as
    | "ADMIN"
    | "EMPLOYEE"
    | "CLIENT"
    | undefined;
  const roleName = (token as any).roleName as string | undefined;
  const perms: string[] = (token as any).perms || [];

  // Employee dashboard access
  if (path.startsWith(EMPLOYEE_ROUTE_PREFIX) && userType === "EMPLOYEE") {
    return NextResponse.next();
  }

  // Client dashboard access
  if (path.startsWith(CLIENT_ROUTE_PREFIX) && userType === "CLIENT") {
    return NextResponse.next();
  }

  // Allow global accessible pages
  if (ALWAYS_ACCESSIBLE.includes(path)) {
    return NextResponse.next();
  }

  // RBAC for admin/staff console pages
  const { resource, action } = derivePageRule(path);
  if (resource && action) {
    if (resource === "dashboard") return NextResponse.next();

    const allowed =
      action === "any"
        ? hasAnyPerm(perms, resource)
        : hasPerm(perms, resource, action);

    if (allowed) return NextResponse.next();

    // Fallback: redirect to first permitted area
    const url = req.nextUrl.clone();
    url.pathname = firstPermittedPath(perms, userType, roleName);
    url.search = "";
    return NextResponse.redirect(url);
  }

  // Non-resource routes → allow
  return NextResponse.next();
}

/* ---------- Next.js middleware matcher ---------- */
export const config = {
  matcher: [
    "/api/:path*",
    "/(console)/:path*",
    "/client/:path*",
    "/((?!_next|static|.*\\..*|favicon.ico).*)",
  ],
};
