// app/api/debug/session/route.ts
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const revalidate = 0;

export async function GET() {
  const session = await getServerSession(authOptions);
  return NextResponse.json(
    {
      ok: true,
      session,
      hint: "If session is null after login, cookie/secret/env mismatch or middleware redirect loop.",
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
