import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";

export async function GET() {
  try {
    const items = await prisma.vacancyApplication.findMany({
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        company: true,
        roleTitle: true,
        vacancyUrl: true,
        matchScore: true,
        status: true,
        includePhoto: true,
        photoSize: true,
        layoutDensity: true,
        applied: true,
        appliedAt: true,
        receivedResponse: true,
        gotInterview: true,
        interviewStage: true,
        applicationOutcome: true,
        trackingNotes: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({
      items: items.map((item) => ({
        ...item,
        appliedAt: item.appliedAt ? item.appliedAt.toISOString() : null,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error, "No se pudo cargar el historial de vacantes.");
  }
}
