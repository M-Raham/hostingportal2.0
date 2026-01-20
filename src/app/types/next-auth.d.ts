import { DefaultSession, DefaultUser } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: number;
      type: "ADMIN" | "EMPLOYEE" | "CLIENT";
      roleName?: string | null; // employee role name if applicable
    } & DefaultSession["user"];
  }

  interface User extends DefaultUser {
    id: number;
    type: "ADMIN" | "EMPLOYEE" | "CLIENT";
    roleName?: string | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: number;
    type: "ADMIN" | "EMPLOYEE" | "CLIENT";
    roleName?: string | null;
  }
}
