// app/employee/layout.tsx
import { ReactNode } from "react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";
import ConsoleNav from "@/components/console/ConsoleNav";
import ConsoleSidebar from "@/components/console/ConsoleSidebar";
import { Toaster } from "@/components/ui/sonner";

function DebugClient() {
  if (typeof window !== "undefined") {
    fetch("/api/auth/session", { cache: "no-store" })
      .then(r => r.json())
      .then(s => console.log("[EMPLOYEE layout] /api/auth/session:", s));
    fetch("/api/debug/session", { cache: "no-store" })
      .then(r => r.json())
      .then(s => console.log("[EMPLOYEE layout] /api/debug/session:", s));
  }
  return null;
}

export default async function EmployeeLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");

  const { name, type, roleName } = session.user as any;
  if (type !== "EMPLOYEE") {
    if (type === "ADMIN") redirect("/dashboard");
    if (type === "CLIENT") redirect("/client");
    redirect("/login");
  }

  // constants: nav height = 4rem (h-16), sidebar width = 16rem (w-64)
  return (
    <div className="min-h-screen bg-gray-50">
      <DebugClient />

      {/* Fixed top nav */}
      <div className="fixed inset-x-0 top-0 z-50 h-16 bg-white border-b">
        <ConsoleNav userName={name ?? "User"} />
      </div>

      {/* Fixed left sidebar (below nav) */}
      <aside className="fixed left-0 top-16 z-40 h-[calc(100vh-4rem)] w-64 bg-white overflow-y-auto">
        <ConsoleSidebar basePath="" type={type} roleName={roleName} />
      </aside>

      {/* Scrollable content area */}
      <main className="pt-16 pl-64 min-h-screen">
        <div className="h-[calc(100vh-4rem)] overflow-y-auto p-6">
          {children}
        </div>
        <Toaster />
      </main>
    </div>
  );
}
