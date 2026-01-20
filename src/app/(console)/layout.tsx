// app/(console)/layout.tsx
import { ReactNode } from "react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";
import ConsoleNav from "@/components/console/ConsoleNav";
import ConsoleSidebar from "@/components/console/ConsoleSidebar";

export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");

  const { name, type, roleName } = session.user as {
    name?: string;
    type: "ADMIN" | "EMPLOYEE" | "CLIENT";
    roleName?: string | null;
  };

  if (type === "CLIENT") redirect("/client");

  // constants: nav height = 4rem (h-16), sidebar width = 16rem (w-64)
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Fixed top nav */}
      <div className="fixed inset-x-0 top-0 z-50 h-16 bg-white border-b">
        <ConsoleNav userName={name ?? "User"} />
      </div>

      {/* Fixed left sidebar (below the nav) */}
      <aside className="fixed left-0 top-16 z-40 h-[calc(100vh-4rem)] w-64 bg-white overflow-y-auto">
        <ConsoleSidebar basePath="" type={type} roleName={roleName} />
      </aside>

      {/* Scrollable content area */}
      <main className="pt-16 pl-64 min-h-screen">
        {/* The inner wrapper controls the scrolling for page content */}
        <div className="h-[calc(100vh-4rem)] overflow-y-auto p-6">
          {children}
        </div>
      </main>
    </div>
  );
}
