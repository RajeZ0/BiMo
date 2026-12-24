import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import { generateStructuredJson } from "@/lib/gemini";
import {
  buildAnalyzeVacancyPrompt,
  vacancyAnalysisResponseSchema,
} from "@/lib/prompts/analyzeVacancyPrompt";
import type { MasterProfile } from "@/types/master-profile";
import type { VacancyAnalysis } from "@/types/vacancy";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const company = String(body.company || "").trim();
    const roleTitle = String(body.roleTitle || "").trim();
    const vacancyUrl = body.vacancyUrl ? String(body.vacancyUrl).trim() : null;
    const vacancyDescription = String(body.vacancyDescription || "").trim();
    const existingAppId = body.applicationId ? String(body.applicationId) : null;

    if (!company || !roleTitle || vacancyDescription.length < 40) {
      return NextResponse.json(
        {
          error:
            "Completa el nombre de la empresa, el puesto y una descripción suficiente de la vacante.",
        },
        { status: 400 }
      );
    }

    const profileRecord = await prisma.masterProfile.findUnique({ where: { id: "default" } });
    if (!profileRecord) {
      return NextResponse.json(
        { error: "Necesitas construir tu Perfil Maestro antes de analizar una vacante." },
        { status: 400 }
      );
    }

    const profile = JSON.parse(profileRecord.profileJson) as MasterProfile;
    const { systemInstruction, prompt } = buildAnalyzeVacancyPrompt(profile, {
      company,
      roleTitle,
      description: vacancyDescription,
    });

    const analysis = await generateStructuredJson<VacancyAnalysis>({
      systemInstruction,
      prompt,
      responseSchema: vacancyAnalysisResponseSchema,
      temperature: 0.2,
    });

    // Allow up to 7 surgical questions (knockout keywords + metric mining)
    analysis.fitQuestions = (analysis.fitQuestions || []).slice(0, 7);
    analysis.matchScore = Math.max(0, Math.min(100, Math.round(analysis.matchScore)));

    const app = existingAppId
      ? await prisma.vacancyApplication.update({
          where: { id: existingAppId },
          data: {
            company,
            roleTitle,
            vacancyUrl,
            vacancyDescription,
            matchScore: analysis.matchScore,
            analysisJson: JSON.stringify(analysis),
            status: "analyzed",
          },
        })
      : await prisma.vacancyApplication.create({
          data: {
            company,
            roleTitle,
            vacancyUrl,
            vacancyDescription,
            matchScore: analysis.matchScore,
            analysisJson: JSON.stringify(analysis),
            includePhoto: profile.basics.photo.includeByDefault && Boolean(profile.basics.photo.url),
            status: "analyzed",
          },
        });

    return NextResponse.json({
      applicationId: app.id,
      analysis,
    });
  } catch (error) {
    return handleApiError(error, "No se pudo analizar la vacante.");
  }
}
