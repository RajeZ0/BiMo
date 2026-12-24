import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import {
  generateFlashcardsAndCasesPdfBytes,
  generatePresentationGuidePdfBytes,
  generateStudyGuidePdfBytes,
} from "@/lib/pdf/generateStudyGuidePdf";
import type { InterviewPrepKit } from "@/types/vacancy";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const applicationId = String(body.applicationId || "").trim();
    const mode =
      body.mode === "flashcards_dossier"
        ? "flashcards_dossier"
        : body.mode === "presentation_guide"
          ? "presentation_guide"
          : "full";
    const topicId = body.topicId ? String(body.topicId).trim() : undefined;
    let prepKit = (body.prepKit || null) as InterviewPrepKit | null;
    let company = String(body.company || "").trim();
    let roleTitle = String(body.roleTitle || "").trim();

    if ((!prepKit || !company) && applicationId) {
      const app = await prisma.vacancyApplication.findUnique({ where: { id: applicationId } });
      if (app) {
        company = company || app.company;
        roleTitle = roleTitle || app.roleTitle;
        if (!prepKit && app.interviewPrepJson) {
          prepKit = JSON.parse(app.interviewPrepJson) as InterviewPrepKit;
        }
      }
    }

    if (!prepKit) {
      return NextResponse.json(
        { error: "Primero genera la guía de preparación para poder descargar el PDF." },
        { status: 400 }
      );
    }

    const pdfBytes =
      mode === "flashcards_dossier"
        ? await generateFlashcardsAndCasesPdfBytes({
            company: company || "Empresa",
            roleTitle: roleTitle || "Vacante",
            prepKit,
            topicId,
          })
        : mode === "presentation_guide"
          ? await generatePresentationGuidePdfBytes({
              company: company || "Empresa",
              roleTitle: roleTitle || "Vacante",
              prepKit,
            })
          : await generateStudyGuidePdfBytes({
              company: company || "Empresa",
              roleTitle: roleTitle || "Vacante",
              prepKit,
            });

    const prefix =
      mode === "flashcards_dossier"
        ? topicId
          ? "Tema_CV_Caso_Flashcards"
          : "CV_Casos_y_Flashcards"
        : mode === "presentation_guide"
          ? "Guia_Presentacion_y_Guion"
          : "Guia_Estudio";

    const safeFileName = `${prefix}_${company || "Entrevista"}_${roleTitle || ""}`
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9 _-]/g, "")
      .replace(/\s+/g, "_")
      .slice(0, 95);

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeFileName || prefix}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error, "No se pudo generar el PDF de la guía de estudio.");
  }
}
