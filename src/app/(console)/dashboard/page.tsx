"use client";

import { signOut, useSession } from "next-auth/react";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function AdminPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "loading") return;
    if (!session) router.replace("/login");
    else if (session.user.type !== "ADMIN") router.replace("/login");
  }, [status, session, router]);

  if (status === "loading") return <div className="p-6">Loading…</div>;
  if (!session || session.user.type !== "ADMIN") return null;

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-2xl font-semibold">Admin Dashboard</h1>
      <p>Welcome, {session.user?.email}</p>
      <button
        onClick={() => signOut({ callbackUrl: "/login" })}
        className="rounded bg-gray-900 text-white px-3 py-2"
      >
        Sign out
      </button>
    </div>
  );
}
