// src/app/api/client/packages/route.ts
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    // Get user ID from session
    const userId = (session.user as any).id;

    if (!userId) {
      return NextResponse.json(
        { error: "User ID not found in session" },
        { status: 400 }
      );
    }

    // First, find the client record for this user
    const client = await prisma.client.findUnique({
      where: { userId: parseInt(userId) },
      select: { id: true },
    });

    if (!client) {
      return NextResponse.json(
        { error: "Client not found" },
        { status: 404 }
      );
    }

    // Fetch package assignments for this client
    const packageAssignments = await prisma.clientPackageAssignment.findMany({
      where: {
        clientId: client.id,
      },
      select: {
        id: true,
        amountPaid: true,
        expectedAmount: true,
        status: true,
        hosting: true,
        domain: true,
        hostingStart: true,
        hostingEnd: true,
        createdAt: true,
        package: {
          select: {
            id: true,
            name: true,
            category: {
              select: {
                name: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    // Transform the data to match the frontend interface
    const packages = packageAssignments.map((assignment) => ({
      id: assignment.id,
      name: assignment.package.name,
      categoryName: assignment.package.category.name,
      status: assignment.status,
      amountPaid: assignment.amountPaid.toString(),
      expectedAmount: assignment.expectedAmount.toString(),
      hosting: assignment.hosting,
      domain: assignment.domain,
      hostingStart: assignment.hostingStart,
      hostingEnd: assignment.hostingEnd,
      createdAt: assignment.createdAt,
    }));

    return NextResponse.json(packages);
  } catch (error) {
    console.error("Error fetching client packages:", error);
    return NextResponse.json(
      { error: "Failed to fetch packages" },
      { status: 500 }
    );
  }
}