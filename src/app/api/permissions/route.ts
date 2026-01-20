// src/app/api/permissions/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function categoryFor(resource: string): string {
  const map: Record<string, string> = {
    roles: "RBAC",
    rolepermissions: "RBAC",
    permissions: "RBAC",
    users: "Users",
    employees: "Employees",
    clients: "Clients",
    forms: "Forms",
    form_responses: "Forms Response", // ✅ canonical
    formresponses: "Forms Response", // legacy -> same category
    packages: "Packages",
    teams: "Teams",
    tasks: "Tasks",
    team_members: "Team",
    teamlead: "Team",
    user_salary: "User & Payroll",
    user_info: "User & Payroll",
    ranks: "Ranks",
    categories: "Categories",
    addons: "Add-ons",
    all: "RBAC",
  };
  return map[resource.toLowerCase()] ?? resource;
}

function labelFor(resource: string, action: string) {
  if (resource === "all" && action === "access") return "All Access";
  const act = action.toLowerCase();
  const res = resource.replace(/_/g, " ");
  const actionNice =
    act === "view"
      ? "View"
      : act === "create"
      ? "Create"
      : act === "update"
      ? "Update"
      : act === "delete"
      ? "Delete"
      : act === "edit"
      ? "Edit"
      : act === "assign"
      ? "Assign"
      : act === "request"
      ? "Request"
      : act === "access"
      ? "Access"
      : act.charAt(0).toUpperCase() + act.slice(1);
  return `${actionNice} ${res.charAt(0).toUpperCase() + res.slice(1)}`;
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const roleIdParam = url.searchParams.get("roleId");
    const includeWildcards = url.searchParams.get("includeWildcards") === "1";
    const roleId = roleIdParam ? Number(roleIdParam) : null;

    // Base query
    let raw = await prisma.permission.findMany({
      select: { resource: true, action: true },
      distinct: ["resource", "action"],
    });

    // If wildcards not requested, filter out `all:access`
    if (!includeWildcards) {
      raw = raw.filter((p) => !(p.resource === "all" && p.action === "access"));
    }

    // Build items
    const items = raw.map(({ resource, action }) => ({
      key: `${resource}:${action}`,
      label: labelFor(resource, action),
      category: categoryFor(resource),
      order: 0, // you can drop order if you don’t care about sorting anymore
    }));

    // Selected permissions for roleId
    let selected: string[] = [];
    if (roleId) {
      const rolePerms = await prisma.permission.findMany({
        where: { roleId },
        select: { resource: true, action: true },
      });
      selected = rolePerms.map((p) => `${p.resource}:${p.action}`);
    }

    return NextResponse.json({ items, selected });
  } catch (err: any) {
    console.error("GET /api/permissions error:", err);
    return NextResponse.json(
      { error: err?.message ?? "Failed to load permissions." },
      { status: 500 }
    );
  }
}

export async function POST() {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}
