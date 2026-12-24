import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import { generateStructuredJson } from "@/lib/gemini";
import {
  buildGenerateCvPrompt,
  generateCvResponseSchema,
} from "@/lib/prompts/generateCvPrompt";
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
import type { GeneratedCVPayload } from "@/types/tailored-cv";
import type { FitAnswer, VacancyAnalysis } from "@/types/vacancy";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const applicationId = String(body.applicationId || "").trim();
    const fitAnswers = (body.fitAnswers || []) as FitAnswer[];
    const confirmedSoftware = Array.isArray(body.confirmedSoftware)
      ? (body.confirmedSoftware as string[]).map((s) => s.trim()).filter(Boolean)
      : [];
    const saveNewFactsToMaster = Boolean(body.saveNewFactsToMaster ?? true);
    const rawLang = String(body.targetLanguage || "auto");
    const targetLanguage: "auto" | "es" | "en" =
      rawLang === "en" || rawLang === "es" ? rawLang : "auto";

    if (!applicationId) {
      return NextResponse.json({ error: "Falta applicationId de la vacante." }, { status: 400 });
    }

    const [profileRecord, application] = await Promise.all([
      prisma.masterProfile.findUnique({ where: { id: "default" } }),
      prisma.vacancyApplication.findUnique({ where: { id: applicationId } }),
    ]);

    if (!profileRecord) {
      return NextResponse.json({ error: "No existe un Perfil Maestro." }, { status: 400 });
    }
    if (!application) {
      return NextResponse.json({ error: "No se encontró la vacante solicitada." }, { status: 404 });
    }

    const profile = JSON.parse(profileRecord.profileJson) as MasterProfile;
    const analysis = application.analysisJson
      ? (JSON.parse(application.analysisJson) as VacancyAnalysis)
      : null;

    const { systemInstruction, prompt } = buildGenerateCvPrompt({
      profile,
      company: application.company,
      roleTitle: application.roleTitle,
      vacancyDescription: application.vacancyDescription,
      analysis,
      fitAnswers,
      confirmedSoftware,
      targetLanguage,
    });

    const generated = await generateStructuredJson<GeneratedCVPayload>({
      systemInstruction,
      prompt,
      responseSchema: generateCvResponseSchema,
      temperature: 0.2,
    });

    if (targetLanguage === "en" || targetLanguage === "es") {
      generated.cv.language = targetLanguage;
    }

    // Auto-sync confirmed Phase 3 answers directly into MasterProfile (skills, experiences, verifiedFacts)
    let syncedProfile: MasterProfile | null = null;
    if (saveNewFactsToMaster) {
      const confirmedAnswers = fitAnswers.filter(
        (a) =>
          (a.hasExperience === "si" || a.hasExperience === "parcial") &&
          a.details.trim().length > 0
      );
      if (confirmedAnswers.length > 0 || confirmedSoftware.length > 0) {
        const now = new Date().toISOString();
        const existingKey = new Set(
          profile.verifiedFacts.map((f) => `${f.question}::${f.answer}`)
        );
        const freshConfirmed = confirmedAnswers.filter(
          (a) =>
            !existingKey.has(
              `[${application.company} - ${application.roleTitle}] ${a.question}::[${a.hasExperience.toUpperCase()}] ${a.details.trim()}`
            )
        );

        if (freshConfirmed.length > 0 || confirmedSoftware.length > 0) {
          const newFacts: VerifiedFact[] = freshConfirmed.map((a) => ({
            id: `fact-${crypto.randomBytes(4).toString("hex")}`,
            source: "phase3_vacancy_fit",
            question: `[${application.company} - ${application.roleTitle}] ${a.question}`,
            answer: `[${a.hasExperience.toUpperCase()}] ${a.details.trim()}`,
            relatedExperienceId: null,
            confirmedAt: now,
          }));

          // Merge confirmed software cleanly into MasterProfile.skills without duplicates
          const existingSkillNorm = new Set(
            profile.skills.flatMap((g) => g.items.map((i) => i.trim().toLowerCase()))
          );
          const brandNewSoftware = confirmedSoftware.filter(
            (sw) => !existingSkillNorm.has(sw.toLowerCase())
          );

          // Consolidate structured skills/experiences/tools into MasterProfile so Phase 2 stays live-synced
          let mergedCore: Omit<MasterProfile, "schemaVersion" | "updatedAt" | "verifiedFacts"> =
            profile;
          if (freshConfirmed.length > 0) {
            try {
              const enrichmentBatch: EnrichmentAnswer[] = freshConfirmed.map((a) => ({
                questionId: a.questionId,
                question: `Requisito confirmado en vacante (${application.company} - ${application.roleTitle}): ${a.requirement}. ${a.question}`,
                answer: `${a.hasExperience === "si" ? "Experiencia confirmada" : "Experiencia parcial"}: ${a.details.trim()}`,
                relatedExperienceId: null,
              }));
              const { systemInstruction: cSys, prompt: cPrompt } = buildConsolidatePrompt(
                profile,
                enrichmentBatch
              );
              mergedCore = await generateStructuredJson<
                Omit<MasterProfile, "schemaVersion" | "updatedAt" | "verifiedFacts">
              >({
                systemInstruction: cSys,
                prompt: cPrompt,
                responseSchema: consolidateProfileResponseSchema,
                temperature: 0.1,
              });
            } catch (syncErr) {
              console.warn("[MasterProfile Auto-Sync] Fallback to verifiedFacts only:", syncErr);
            }
          }

          if (brandNewSoftware.length > 0) {
            const nextSkills = [...(mergedCore.skills || [])];
            const swGroupIdx = nextSkills.findIndex((g) =>
              /software|herramienta|plataforma|tool/i.test(g.category)
            );
            if (swGroupIdx >= 0) {
              const existingInGroup = new Set(
                nextSkills[swGroupIdx].items.map((i) => i.toLowerCase())
              );
              nextSkills[swGroupIdx] = {
                ...nextSkills[swGroupIdx],
                items: [
                  ...nextSkills[swGroupIdx].items,
                  ...brandNewSoftware.filter((s) => !existingInGroup.has(s.toLowerCase())),
                ],
              };
            } else {
              nextSkills.push({
                category: "Software y Herramientas",
                items: brandNewSoftware,
              });
            }
            mergedCore = { ...mergedCore, skills: nextSkills };

            newFacts.push({
              id: `fact-${crypto.randomBytes(4).toString("hex")}`,
              source: "phase3_vacancy_fit",
              question: `[${application.company}] Software confirmado`,
              answer: brandNewSoftware.join(", "),
              relatedExperienceId: null,
              confirmedAt: now,
            });
          }

          if (newFacts.length > 0 || brandNewSoftware.length > 0) {
            syncedProfile = mergeMasterProfilesSafely(
              profile,
              mergedCore,
              [...profile.verifiedFacts, ...newFacts],
              now
            );

            await prisma.masterProfile.update({
              where: { id: "default" },
              data: {
                profileJson: JSON.stringify(syncedProfile),
                isEnriched: true,
              },
            });
          }
        }
      }
    }

    const updatedApp = await prisma.vacancyApplication.update({
      where: { id: applicationId },
      data: {
        fitAnswersJson: JSON.stringify(fitAnswers),
        generatedCvJson: JSON.stringify(generated.cv),
        applicationGuideJson: JSON.stringify(generated.guide),
        status: "generated",
      },
    });

    return NextResponse.json({
      applicationId: updatedApp.id,
      cv: generated.cv,
      guide: generated.guide,
      updatedProfile: syncedProfile,
      includePhoto: updatedApp.includePhoto,
      photoSize: updatedApp.photoSize,
      photoLayout: updatedApp.photoLayoutJson ? JSON.parse(updatedApp.photoLayoutJson) : null,
      layoutDensity: updatedApp.layoutDensity,
    });
  } catch (error) {
    return handleApiError(error, "No se pudo generar el CV optimizado.");
  }
}
