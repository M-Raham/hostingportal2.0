// lib/clientAuth.ts
import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";

export async function requireClient(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    throw new Error("Unauthorized");
  }

  const userType = session.user.type;
  const userId = session.user.id;

  if (userType !== "CLIENT") {
    throw new Error("Access denied - Clients only");
  }

  // Find the organization(s) this client belongs to
  const orgMembership = await prisma.organizationMember.findFirst({
    where: { userId },
    include: {
      organization: {
        select: {
          id: true,
          slug: true,
          name: true,
          isActive: true,
          welcomeMsg: true,
        },
      },
    },
  });

  if (!orgMembership || !orgMembership.organization) {
    throw new Error("Client organization not found");
  }

  const org = orgMembership.organization;

  if (!org.isActive) {
    throw new Error("Client organization is not active");
  }

  return {
    organization: org,
    organizationId: org.id,
    userId,
    session,
  };
}
