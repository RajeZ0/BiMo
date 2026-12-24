import { NextRequest, NextResponse } from "next/server";
import { Type, type Schema } from "@google/genai";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import { generateStructuredJson } from "@/lib/gemini";
import type { MasterProfile } from "@/types/master-profile";
import type { TailoredCV } from "@/types/tailored-cv";
import type { InterviewPrepKit, StudyTopicDeepDive } from "@/types/vacancy";

const deepDiveResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    executiveExplanation: { type: Type.STRING },
    stepByStepFramework: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    realCaseSimulation: {
      type: Type.OBJECT,
      properties: {
        scenario: { type: Type.STRING },
        expertResolution: { type: Type.STRING },
      },
      required: ["scenario", "expertResolution"],
    },
    quickFlashcards: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          answer: { type: Type.STRING },
        },
        required: ["question", "answer"],
      },
    },
    howToConnectWithYourCv: { type: Type.STRING },
    cvNarrative: {
      type: Type.OBJECT,
      properties: {
        methodologyUsed: { type: Type.STRING },
        situation: { type: Type.STRING },
        stepByStepHowIDidIt: { type: Type.ARRAY, items: { type: Type.STRING } },
        resultAndValidation: { type: Type.STRING },
        spokenScript: { type: Type.STRING },
      },
      required: [
        "methodologyUsed",
        "situation",
        "stepByStepHowIDidIt",
        "resultAndValidation",
        "spokenScript",
      ],
    },
    cvClarifyingQuestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          question: { type: Type.STRING },
          placeholder: { type: Type.STRING },
        },
        required: ["id", "question", "placeholder"],
      },
    },
  },
  required: [
    "executiveExplanation",
    "stepByStepFramework",
    "realCaseSimulation",
    "quickFlashcards",
    "howToConnectWithYourCv",
    "cvNarrative",
    "cvClarifyingQuestions",
  ],
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const applicationId = String(body.applicationId || "").trim();
    const topicId = String(body.topicId || "").trim();

    if (!applicationId || !topicId) {
      return NextResponse.json(
        { error: "Faltan applicationId y topicId para profundizar el tema." },
        { status: 400 }
      );
    }

    const [profileRecord, application] = await Promise.all([
      prisma.masterProfile.findUnique({ where: { id: "default" } }),
      prisma.vacancyApplication.findUnique({ where: { id: applicationId } }),
    ]);

    if (!profileRecord || !application || !application.interviewPrepJson) {
      return NextResponse.json(
        { error: "Primero genera la guía de entrevista de esta vacante." },
        { status: 404 }
      );
    }

    const profile = JSON.parse(profileRecord.profileJson) as MasterProfile;
    const prepKit = JSON.parse(application.interviewPrepJson) as InterviewPrepKit;
    const tailoredCv = application.generatedCvJson
      ? (JSON.parse(application.generatedCvJson) as TailoredCV)
      : null;

    const targetTopic = prepKit.studyTopics.find((t) => t.id === topicId);
    if (!targetTopic) {
      return NextResponse.json({ error: "Tema de estudio no encontrado." }, { status: 404 });
    }

    const isEn = prepKit.language === "en";
    const langInstruction = isEn
      ? "Redacta 'quickFlashcards' y 'realCaseSimulation' en inglés profesional técnico (y puedes dar notas claras en español en 'howToConnectWithYourCv')."
      : "Redacta todo en español técnico claro, profundo y práctico (conservando términos técnicos estándar en inglés cuando corresponda).";

    const systemInstruction = `Eres un mentor técnico senior y entrevistador de élite.
Tu objetivo es crear un **Módulo de Estudio Profundo** listo para dominar un tema específico ANTES de una entrevista real en ${application.company} para el puesto de ${application.roleTitle}.

REQUISITOS DE ROBUSTEZ:
1. "executiveExplanation": explicación clara, técnica y sin rodeos (2 párrafos sólidos) de qué es, cómo funciona realmente en producción y por qué importa en el puesto de ${application.company}.
2. "stepByStepFramework": 4 a 6 pasos concretos, comandos reales, consultas SQL, fórmulas o checklist operativo que el candidato debe memorizar y explicar paso a paso si le piden resolver algo.
3. "realCaseSimulation":
   - "scenario": un caso práctico o problema realista que el entrevistador de ${application.company} podría plantearle en vivo.
   - "expertResolution": respuesta estructurada de nivel senior/sólido paso a paso demostrando diagnóstico, herramientas y prevención.
4. "quickFlashcards": 4 a 5 preguntas relámpago de entrevista con respuesta directa, precisa y memorizable (2–4 líneas máximo por respuesta).
5. "howToConnectWithYourCv": resumen corto (2 líneas) del puente principal entre este tema y el CV real del candidato.
6. "cvNarrative" (EXPLICACIÓN CLARA EN PRIMERA PERSONA DE CÓMO SE HIZO USANDO METODOLOGÍA STAR / TÉCNICA):
   - NO des consejos genéricos en segunda persona ("enfatiza que dominas..."). Redacta EN PRIMERA PERSONA cómo el candidato explica de verdad cómo ejecutó esto (o su experiencia transferible real) usando el Perfil Maestro y CV enviado sin inventar nada falso:
   - "methodologyUsed": metodología aplicada para estructurar la respuesta (ej. "STAR + Ciclo ITIL", "STAR + Troubleshooting estructurado", "CAR + Validación de calidad").
   - "situation": contexto real y problema concreto que enfrentó (en primera persona).
   - "stepByStepHowIDidIt": 3 a 5 pasos técnicos claros en primera persona explicando CÓMO lo hizo realmente (herramientas, diagnóstico, ejecución, documentación).
   - "resultAndValidation": cómo validó que funcionó y el resultado medible real.
   - "spokenScript": texto corrido, natural y explicativo (en primera persona, 90–140 palabras) listo para decir en la entrevista.
7. "cvClarifyingQuestions" (2 a 4 preguntas puntuales al candidato):
   - Pregúntale detalles operativos concretos que NO están escritos en su CV para que él los responda y luego la IA refine su "cvNarrative" con 100% precisión real (ej. "¿Qué herramienta o pantalla revisabas primero cuando ocurría este fallo?", "¿Cómo validabas con el usuario final antes de cerrar el ticket?", "¿Qué caso concreto te costó más trabajo resolver?").
8. Cero emojis, cero vaguedades y cero invenciones de herramientas que no estén en el CV/Perfil Maestro. ${langInstruction}`;

    const prompt = `TEMA A PROFUNDIZAR: ${targetTopic.topic}
POR QUÉ LO PREGUNTAN: ${targetTopic.whyTheyAsk}
CONCEPTOS BASE: ${targetTopic.keyConcepts.join(" | ")}

EMPRESA Y PUESTO: ${application.company} — ${application.roleTitle}
DESCRIPCIÓN DE LA VACANTE:
${application.vacancyDescription.slice(0, 3500)}

CV ENVIADO DEL CANDIDATO:
${tailoredCv ? JSON.stringify(tailoredCv, null, 2) : JSON.stringify(profile.experiences, null, 2)}

Genera el Módulo de Estudio Profundo en JSON.`;

    const aiDeep = await generateStructuredJson<Omit<StudyTopicDeepDive, "generatedAt">>({
      systemInstruction,
      prompt,
      responseSchema: deepDiveResponseSchema,
      temperature: 0.25,
    });

    const deepDive: StudyTopicDeepDive = {
      ...aiDeep,
      generatedAt: new Date().toISOString(),
    };

    const updatedKit: InterviewPrepKit = {
      ...prepKit,
      studyTopics: prepKit.studyTopics.map((t) =>
        t.id === topicId ? { ...t, deepDive } : t
      ),
    };

    await prisma.vacancyApplication.update({
      where: { id: applicationId },
      data: { interviewPrepJson: JSON.stringify(updatedKit) },
    });

    return NextResponse.json({ interviewPrep: updatedKit, topicId, deepDive });
  } catch (error) {
    return handleApiError(error, "No se pudo profundizar el tema de estudio.");
  }
}
