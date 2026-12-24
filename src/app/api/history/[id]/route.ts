import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const item = await prisma.vacancyApplication.findUnique({ where: { id } });

    if (!item) {
      return NextResponse.json({ error: "Vacante no encontrada." }, { status: 404 });
    }

    return NextResponse.json({
      id: item.id,
      company: item.company,
      roleTitle: item.roleTitle,
      vacancyUrl: item.vacancyUrl,
      vacancyDescription: item.vacancyDescription,
      matchScore: item.matchScore,
      analysis: item.analysisJson ? JSON.parse(item.analysisJson) : null,
      fitAnswers: item.fitAnswersJson ? JSON.parse(item.fitAnswersJson) : [],
      generatedCv: item.generatedCvJson ? JSON.parse(item.generatedCvJson) : null,
      applicationGuide: item.applicationGuideJson ? JSON.parse(item.applicationGuideJson) : null,
      chatHistory: item.chatHistoryJson ? JSON.parse(item.chatHistoryJson) : [],
      interviewPrep: item.interviewPrepJson ? JSON.parse(item.interviewPrepJson) : null,
      includePhoto: item.includePhoto,
      photoSize: item.photoSize,
      photoLayout: item.photoLayoutJson ? JSON.parse(item.photoLayoutJson) : null,
      layoutDensity: item.layoutDensity,
      status: item.status,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error, "No se pudo obtener el detalle de la vacante.");
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();

    const data: Record<string, unknown> = {};
    if (body.generatedCv !== undefined) {
      data.generatedCvJson = JSON.stringify(body.generatedCv);
    }
    if (body.interviewPrep !== undefined) {
      data.interviewPrepJson = body.interviewPrep ? JSON.stringify(body.interviewPrep) : null;
    }
    if (body.includePhoto !== undefined) {
      data.includePhoto = Boolean(body.includePhoto);
    }
    if (body.photoSize !== undefined) {
      data.photoSize = String(body.photoSize);
    }
    if (body.photoLayout !== undefined) {
      data.photoLayoutJson = body.photoLayout ? JSON.stringify(body.photoLayout) : null;
    }
    if (body.layoutDensity !== undefined) {
      data.layoutDensity = String(body.layoutDensity);
    }
    // Application tracker fields
    if (body.applied !== undefined) {
      const appliedBool = Boolean(body.applied);
      data.applied = appliedBool;
      if (body.appliedAt !== undefined) {
        data.appliedAt = body.appliedAt ? new Date(String(body.appliedAt)) : null;
      } else if (appliedBool) {
        data.appliedAt = new Date();
      } else {
        data.appliedAt = null;
      }
    } else if (body.appliedAt !== undefined) {
      data.appliedAt = body.appliedAt ? new Date(String(body.appliedAt)) : null;
    }
    if (body.receivedResponse !== undefined) {
      data.receivedResponse = Boolean(body.receivedResponse);
    }
    if (body.gotInterview !== undefined) {
      data.gotInterview = Boolean(body.gotInterview);
    }
    if (body.interviewStage !== undefined) {
      data.interviewStage = body.interviewStage ? String(body.interviewStage) : null;
    }
    if (body.applicationOutcome !== undefined) {
      data.applicationOutcome = String(body.applicationOutcome);
    }
    if (body.trackingNotes !== undefined) {
      data.trackingNotes = body.trackingNotes ? String(body.trackingNotes) : null;
    }

    const updated = await prisma.vacancyApplication.update({
      where: { id },
      data,
    });

    return NextResponse.json({
      ok: true,
      id: updated.id,
      updatedAt: updated.updatedAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error, "No se pudieron guardar los cambios del CV.");
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.vacancyApplication.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "No se pudo eliminar la vacante del historial.");
  }
}
