import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import { generateStructuredJson } from "@/lib/gemini";
import {
  buildConsolidatePrompt,
  consolidateProfileResponseSchema,
} from "@/lib/prompts/interviewPrompt";
import {
  type EnrichmentAnswer,
  type MasterProfile,
  type VerifiedFact,
} from "@/types/master-profile";
import { mergeMasterProfilesSafely } from "@/lib/profileMerge";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const answers = (body.answers || []) as EnrichmentAnswer[];

    const record = await prisma.masterProfile.findUnique({ where: { id: "default" } });
    if (!record) {
      return NextResponse.json(
        { error: "No existe un Perfil Maestro base para consolidar." },
        { status: 400 }
      );
    }

    const currentProfile = JSON.parse(record.profileJson) as MasterProfile;
    const answered = answers.filter((a) => !a.skipped && a.answer.trim().length > 0);

    let updatedCore: Omit<MasterProfile, "schemaVersion" | "updatedAt" | "verifiedFacts"> =
      currentProfile;

    if (answered.length > 0) {
      const { systemInstruction, prompt } = buildConsolidatePrompt(currentProfile, answered);
      updatedCore = await generateStructuredJson<
        Omit<MasterProfile, "schemaVersion" | "updatedAt" | "verifiedFacts">
      >({
        systemInstruction,
        prompt,
        responseSchema: consolidateProfileResponseSchema,
        temperature: 0.1,
      });
    }

    const now = new Date().toISOString();
    const newFacts: VerifiedFact[] = answered.map((a) => ({
      id: `fact-${crypto.randomBytes(4).toString("hex")}`,
      source: "phase2_enrichment",
      question: a.question,
      answer: a.answer.trim(),
      relatedExperienceId: a.relatedExperienceId ?? null,
      confirmedAt: now,
    }));

    const consolidated = mergeMasterProfilesSafely(
      currentProfile,
      updatedCore,
      [...(currentProfile.verifiedFacts || []), ...newFacts],
      now
    );

    await prisma.masterProfile.update({
      where: { id: "default" },
      data: {
        profileJson: JSON.stringify(consolidated),
        photoPath: consolidated.basics.photo.url,
        isEnriched: true,
      },
    });

    return NextResponse.json({ profile: consolidated, isEnriched: true });
  } catch (error) {
    return handleApiError(error, "No se pudo consolidar el Perfil Maestro.");
  }
}
