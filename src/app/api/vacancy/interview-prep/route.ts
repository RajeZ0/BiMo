import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import { generateStructuredJson } from "@/lib/gemini";
import {
  buildInterviewPrepPrompt,
  interviewPrepResponseSchema,
} from "@/lib/prompts/interviewPrepPrompt";
import type { MasterProfile } from "@/types/master-profile";
import type { TailoredCV } from "@/types/tailored-cv";
import type {
  InterviewPrepKit,
  InterviewStageType,
  VacancyAnalysis,
} from "@/types/vacancy";

const VALID_STAGES = new Set<InterviewStageType>([
  "pre_entrevista",
  "primera_entrevista",
  "tecnica",
  "ingles",
]);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const applicationId = String(body.applicationId || "").trim();
    const rawStage = String(body.stage || "pre_entrevista") as InterviewStageType;
    const stage: InterviewStageType = VALID_STAGES.has(rawStage)
      ? rawStage
      : "pre_entrevista";
    const language: "es" | "en" =
      body.language === "en" || stage === "ingles" ? "en" : "es";

    if (!applicationId) {
      return NextResponse.json({ error: "Falta applicationId." }, { status: 400 });
    }

    const [profileRecord, application] = await Promise.all([
      prisma.masterProfile.findUnique({ where: { id: "default" } }),
      prisma.vacancyApplication.findUnique({ where: { id: applicationId } }),
    ]);

    if (!profileRecord) {
      return NextResponse.json({ error: "No existe un Perfil Maestro." }, { status: 400 });
    }
    if (!application) {
      return NextResponse.json({ error: "Vacante no encontrada." }, { status: 404 });
    }

    const profile = JSON.parse(profileRecord.profileJson) as MasterProfile;
    const tailoredCv = application.generatedCvJson
      ? (JSON.parse(application.generatedCvJson) as TailoredCV)
      : null;
    const analysis = application.analysisJson
      ? (JSON.parse(application.analysisJson) as VacancyAnalysis)
      : null;

    const { systemInstruction, prompt } = buildInterviewPrepPrompt({
      company: application.company,
      roleTitle: application.roleTitle,
      vacancyDescription: application.vacancyDescription,
      stage,
      language,
      tailoredCv,
      analysis,
      profile,
    });

    const aiKit = await generateStructuredJson<
      Omit<InterviewPrepKit, "stage" | "language" | "generatedAt">
    >({
      systemInstruction,
      prompt,
      responseSchema: interviewPrepResponseSchema,
      temperature: 0.25,
    });

    const fullKit: InterviewPrepKit = {
      stage,
      language,
      generatedAt: new Date().toISOString(),
      ...aiKit,
      studyTopics: (aiKit.studyTopics || []).map((t) => ({ ...t, checked: false })),
    };

    await prisma.vacancyApplication.update({
      where: { id: applicationId },
      data: {
        interviewPrepJson: JSON.stringify(fullKit),
      },
    });

    return NextResponse.json({ interviewPrep: fullKit });
  } catch (error) {
    return handleApiError(error, "No se pudo generar la guía de preparación para entrevista.");
  }
}
