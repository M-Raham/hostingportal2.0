// app/(public)/page.tsx
import { getServerSession } from "next-auth";
import { authOptions } from "../api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";

function slugifyRole(name?: string | null) {
  return (name ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "employee";
}

export default async function PublicHome({ searchParams }: { searchParams: { [k: string]: string } }) {
  const debug = searchParams?.debug === "1";
  const session = await getServerSession(authOptions);

  console.log("[PUBLIC] session:", session?.user);

  if (!session?.user) {
    if (debug) {
      // render a tiny banner so you see it in the UI
      return (
        <div style={{ padding: 16 }}>
          <div style={{ background: "#fee2e2", padding: 12, borderRadius: 8, marginBottom: 12 }}>
            <strong>Debug:</strong> No session, redirecting to /login
          </div>
        </div>
      );
    }
    redirect("/login");
  }

  const u = session.user as any;
  if (u.type === "ADMIN") redirect("/dashboard");
  if (u.type === "CLIENT") redirect("/client");
  if (u.type === "EMPLOYEE") redirect(`/employee/${slugifyRole(u.roleName)}`);

  redirect("/login");
}
