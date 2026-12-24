import { NextRequest, NextResponse } from "next/server";
import { Type, type Schema } from "@google/genai";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import { generateStructuredJson } from "@/lib/gemini";
import type { MasterProfile } from "@/types/master-profile";
import type { TailoredCV } from "@/types/tailored-cv";
import type {
  CvRealNarrative,
  InterviewPrepKit,
} from "@/types/vacancy";

const storyResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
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
  },
  required: ["howToConnectWithYourCv", "cvNarrative"],
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const applicationId = String(body.applicationId || "").trim();
    const topicId = String(body.topicId || "").trim();
    const answers = Array.isArray(body.answers)
      ? (body.answers as Array<{ id: string; question: string; answer: string }>)
      : [];

    if (!applicationId || !topicId) {
      return NextResponse.json(
        { error: "Faltan applicationId y topicId." },
        { status: 400 }
      );
    }

    const [profileRecord, application] = await Promise.all([
      prisma.masterProfile.findUnique({ where: { id: "default" } }),
      prisma.vacancyApplication.findUnique({ where: { id: applicationId } }),
    ]);

    if (!profileRecord || !application || !application.interviewPrepJson) {
      return NextResponse.json(
        { error: "No se encontró la guía de entrevista para esta vacante." },
        { status: 404 }
      );
    }

    const profile = JSON.parse(profileRecord.profileJson) as MasterProfile;
    const prepKit = JSON.parse(application.interviewPrepJson) as InterviewPrepKit;
    const tailoredCv = application.generatedCvJson
      ? (JSON.parse(application.generatedCvJson) as TailoredCV)
      : null;

    const targetTopic = prepKit.studyTopics.find((t) => t.id === topicId);
    if (!targetTopic || !targetTopic.deepDive) {
      return NextResponse.json(
        { error: "Primero profundiza este tema antes de personalizar la explicación." },
        { status: 404 }
      );
    }

    const answered = answers.filter((a) => a.answer && a.answer.trim().length > 0);
    if (answered.length === 0) {
      return NextResponse.json(
        { error: "Responde al menos una pregunta para personalizar tu explicación real." },
        { status: 400 }
      );
    }

    const isEn = prepKit.language === "en";
    const langRule = isEn
      ? "Redacta 'cvNarrative' y especialmente 'spokenScript' en INGLÉS profesional claro y natural, listo para decir en la entrevista."
      : "Redacta todo en ESPAÑOL técnico claro, natural y explicativo (primera persona), listo para estudiar y decir en voz alta en entrevista.";

    const systemInstruction = `Eres un coach senior de entrevistas técnicas.
El candidato acaba de responder preguntas específicas sobre CÓMO realizó realmente su trabajo en relación con el tema "${targetTopic.topic}" para la vacante de ${application.roleTitle} en ${application.company}.

TU MISIÓN:
Construye una explicación clara, estructurada con metodología (STAR + metodología técnica del tema), en PRIMERA PERSONA, 100% honesta y defendible ante repreguntas técnicas:
- Usa ÚNICAMENTE lo que el candidato confirmó en sus respuestas reales, su CV enviado y su Perfil Maestro (CERO alucinaciones ni herramientas inventadas).
- Si el candidato aclaró que alguna herramienta solo la conoce teóricamente o a nivel básico, enmarca la explicación con honestidad técnica destacando exactamente qué SÍ hizo paso a paso y cómo se transfiere al entorno de ${application.company}.
- "stepByStepHowIDidIt": 3 a 5 pasos concretos y claros en primera persona ("1. Primero revisaba...", "2. Después ejecutaba...", "3. Validaba con...").
- "spokenScript": párrafo explicativo natural, fluido y contundente en primera persona (100 a 160 palabras) que el candidato pueda decir en entrevista sin sonar robótico.
- Cero emojis. ${langRule}`;

    const prompt = `TEMA DE ESTUDIO: ${targetTopic.topic}
EMPRESA Y PUESTO: ${application.company} — ${application.roleTitle}

RESPUESTAS REALES DEL CANDIDATO (PRIORIDAD MÁXIMA — BASE DE LA EXPLICACIÓN):
${JSON.stringify(answered, null, 2)}

CV ENVIADO A ESTA VACANTE:
${tailoredCv ? JSON.stringify(tailoredCv, null, 2) : "No disponible"}

PERFIL MAESTRO VERIFICADO:
${JSON.stringify(profile.experiences, null, 2)}

Genera la explicación personalizada clara y paso a paso en JSON.`;

    const result = await generateStructuredJson<{
      howToConnectWithYourCv: string;
      cvNarrative: CvRealNarrative;
    }>({
      systemInstruction,
      prompt,
      responseSchema: storyResponseSchema,
      temperature: 0.2,
    });

    const answerMap = new Map(answers.map((a) => [a.id, a.answer]));

    const updatedKit: InterviewPrepKit = {
      ...prepKit,
      studyTopics: prepKit.studyTopics.map((t) => {
        if (t.id !== topicId || !t.deepDive) return t;
        return {
          ...t,
          deepDive: {
            ...t.deepDive,
            howToConnectWithYourCv: result.howToConnectWithYourCv,
            cvNarrative: result.cvNarrative,
            cvClarifyingQuestions: (t.deepDive.cvClarifyingQuestions || []).map((q) => ({
              ...q,
              userAnswer: answerMap.get(q.id) ?? q.userAnswer ?? "",
            })),
          },
        };
      }),
    };

    await prisma.vacancyApplication.update({
      where: { id: applicationId },
      data: { interviewPrepJson: JSON.stringify(updatedKit) },
    });

    return NextResponse.json({ interviewPrep: updatedKit });
  } catch (error) {
    return handleApiError(error, "No se pudo construir la explicación personalizada.");
  }
}
