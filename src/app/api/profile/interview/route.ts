import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import { generateStructuredJson } from "@/lib/gemini";
import {
  buildInterviewPrompt,
  interviewQuestionsResponseSchema,
} from "@/lib/prompts/interviewPrompt";
import type { EnrichmentQuestion, MasterProfile } from "@/types/master-profile";

interface InterviewResponse {
  diagnosticSummary: string;
  detectedGaps: string[];
  questions: EnrichmentQuestion[];
}

export async function POST() {
  try {
    const record = await prisma.masterProfile.findUnique({ where: { id: "default" } });
    if (!record) {
      return NextResponse.json(
        { error: "Primero debes cargar al menos un CV base en la Fase 1." },
        { status: 400 }
      );
    }

    const profile = JSON.parse(record.profileJson) as MasterProfile;
    const { systemInstruction, prompt } = buildInterviewPrompt(profile);

    const result = await generateStructuredJson<InterviewResponse>({
      systemInstruction,
      prompt,
      responseSchema: interviewQuestionsResponseSchema,
      temperature: 0.25,
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, "No se pudieron generar las preguntas de enriquecimiento.");
  }
}
