"use client";

import { FormEvent, useState, useEffect } from "react";
import { signIn, useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";

export default function LoginPage() {
  const { data: session, status } = useSession();
  const [loading, setLoading] = useState(false);
  const params = useSearchParams();
  const router = useRouter();
  const error = params.get("error");

  useEffect(() => {
    if (status === "authenticated" && session?.user) {
      const { type, roleName } = session.user as any;
      const dest =
        type === "ADMIN"
          ? "/dashboard"
          : type === "EMPLOYEE"
          ? `/employee/${String(roleName || "").toLowerCase()}`
          : type === "CLIENT"
          ? "/client"
          : "/";
      router.replace(dest);
    }
  }, [status, session, router]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = e.currentTarget;
    const email = (form.elements.namedItem("email") as HTMLInputElement).value;
    const password = (form.elements.namedItem("password") as HTMLInputElement).value;

    const res = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });

    if (!res?.ok) {
      setLoading(false);
      alert("Invalid credentials");
      return;
    }

    const sess = await fetch("/api/debug/session", { cache: "no-store" }).then(r => r.json());
    const { type, roleName } = sess?.user ?? {};
    const dest =
      type === "ADMIN"
        ? "/dashboard"
        : type === "EMPLOYEE"
        ? `/employee/${String(roleName || "").toLowerCase()}`
        : type === "CLIENT"
        ? "/client"
        : "/";
    router.replace(dest);
    setLoading(false);
  }

  if (status === "authenticated") {
    // Prevent flash of form while redirecting
    return null;
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4 border p-6 rounded">
        <h1 className="text-2xl font-semibold text-center">Sign in</h1>
        {error && <p className="text-sm text-red-600 text-center">{error}</p>}
        {/* form fields */}
        <div>
          <label className="block text-sm mb-1">Email</label>
          <input
            name="email"
            type="email"
            className="w-full border rounded px-3 py-2"
            placeholder="admin@gmail.com"
            defaultValue="admin@gmail.com"
          />
        </div>
        <div>
          <label className="block text-sm mb-1">Password</label>
          <input
            name="password"
            type="password"
            className="w-full border rounded px-3 py-2"
            placeholder="••••••••"
            defaultValue="admin123"
          />
        </div>
        <button
          disabled={loading}
          className="w-full rounded bg-black text-white py-2 disabled:opacity-60"
        >
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
}
