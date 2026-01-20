// app/api/auth/[...nextauth]/route.ts
import NextAuth, { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const revalidate = 0;

const prisma = new PrismaClient();

/* ---------- tiny helpers ---------- */
const norm = (x: string) => (x || "").trim().toLowerCase();
const snake = (x: string) =>
  norm(x).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/_{2,}/g, "_");
const canonResource = (r: string) => snake(r);
const actionKey = (resource: string, action: string) =>
  `${canonResource(resource)}_${norm(action)}`;

/* ---------- compute perms from DB ---------- */
async function computeUserPerms(userId: string | number): Promise<string[]> {
  const uid = Number(userId);

  // Global role-based permissions via Employee.role.permission
  const rolePerms = await prisma.permission.findMany({
    where: {
      role: {
        employees: {
          some: { userId: uid },
        },
      },
    },
    select: { resource: true, action: true },
  });

  const keys = new Set<string>();
  for (const p of rolePerms) {
    const R = canonResource(p.resource);
    const A = norm(p.action);
    if (R && A) keys.add(actionKey(R, A));
  }

  return Array.from(keys);
}

/* ---------- NextAuth configuration ---------- */
export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },

  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: { email: {}, password: {} },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        const user = await prisma.user.findUnique({
          where: { email: credentials.email.toLowerCase() },
          include: {
            employee: {
              include: {
                role: true,
              },
            },
          },
        });

        if (!user) return null;

        const ok = await bcrypt.compare(credentials.password, user.password);
        if (!ok) return null;

        const result = {
          id: user.id,
          name: user.name,
          email: user.email,
          type: user.type, // Direct enum field (ADMIN | EMPLOYEE | CLIENT)
          roleName: user.employee?.role?.name ?? null,
        };

        console.log("[AUTH] authorize OK ->", {
          id: result.id,
          email: result.email,
          type: result.type,
          roleName: result.roleName,
        });

        return result;
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        (token as any).id = (user as any).id;
        (token as any).type = (user as any).type;
        (token as any).roleName = (user as any).roleName ?? null;
      }

      const userId = (token as any).id;
      if (userId != null) {
        try {
          const perms = await computeUserPerms(userId);
          (token as any).perms = perms;
          console.log("[AUTH] jwt perms count ->", perms.length);
        } catch (e) {
          console.error("[AUTH] jwt perms error", e);
          (token as any).perms = [];
        }
      }

      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = (token as any).id;
        (session.user as any).type = (token as any).type;
        (session.user as any).roleName = (token as any).roleName ?? null;
      }

      (session as any).perms = (token as any).perms || [];

      console.log("[AUTH] session ->", {
        user: {
          id: (session.user as any).id,
          type: (session.user as any).type,
          roleName: (session.user as any).roleName,
          email: session.user?.email,
          name: session.user?.name,
        },
        permsCount: ((session as any).perms as string[])?.length ?? 0,
      });

      return session;
    },

    async redirect({ url, baseUrl }) {
      if (url.startsWith(baseUrl)) return url;
      if (url.startsWith("/")) return `${baseUrl}${url}`;
      return `${baseUrl}/`;
    },
  },

  secret: process.env.NEXTAUTH_SECRET,
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
