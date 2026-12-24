import { NextRequest, NextResponse } from "next/server";
import { Type, type Schema } from "@google/genai";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import { generateStructuredJson } from "@/lib/gemini";
import type { MasterProfile } from "@/types/master-profile";

const deepDiveSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          focus: { type: Type.STRING },
          question: { type: Type.STRING },
          placeholder: { type: Type.STRING },
        },
        required: ["id", "focus", "question", "placeholder"],
      },
    },
  },
  required: ["questions"],
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const experienceId = String(body.experienceId || "").trim();
    if (!experienceId) {
      return NextResponse.json({ error: "Falta experienceId." }, { status: 400 });
    }

    const record = await prisma.masterProfile.findUnique({ where: { id: "default" } });
    if (!record) {
      return NextResponse.json({ error: "No existe un Perfil Maestro." }, { status: 400 });
    }

    const profile = JSON.parse(record.profileJson) as MasterProfile;
    const exp = profile.experiences.find((e) => e.id === experienceId);
    if (!exp) {
      return NextResponse.json({ error: "Experiencia no encontrada." }, { status: 404 });
    }

    const systemInstruction = `Eres un entrevistador técnico experto en minería de logros XYZ para CVs de alto impacto (Big 4 / FAANG / ATS).
Recibes UNA experiencia laboral específica del candidato. Formula exactamente 4 preguntas QUIRÚRGICAS y muy fáciles de responder para extraer información que hoy falta y que elevará dramáticamente sus bullets:
1. Métrica de tiempo o eficiencia (¿cuántas horas/días ahorró, cuánto redujo el tiempo de respuesta/proceso, cuántos tickets o reportes al mes?).
2. Alcance y escala real (¿cuántos usuarios, equipos, clientes, áreas o líderes fueron impactados?).
3. Herramientas, tecnologías o metodologías exactas que usó pero no detalló (nombres exactos para ATS).
4. Logro más difícil o problema crítico que resolvió (un caso concreto que demuestre iniciativa e impacto de negocio).

REGLAS:
- NO preguntes datos que ya aparezcan claros en la experiencia.
- Cada pregunta debe tener un "focus" corto (ej. "Métrica de eficiencia", "Escala real", "Stack técnico", "Impacto clave") y un "placeholder" con ejemplo concreto.
- Cero emojis, directo y en español.`;

    const prompt = `EXPERIENCIA A REFORZAR:
${JSON.stringify(exp, null, 2)}

ROLES OBJETIVO DEL CANDIDATO:
${JSON.stringify(profile.preferences.targetRoles)}

Genera 4 preguntas quirúrgicas para minar logros medibles y herramientas exactas de esta experiencia.`;

    const result = await generateStructuredJson<{
      questions: Array<{ id: string; focus: string; question: string; placeholder: string }>;
    }>({
      systemInstruction,
      prompt,
      responseSchema: deepDiveSchema,
      temperature: 0.25,
    });

    return NextResponse.json({ experienceId, questions: (result.questions || []).slice(0, 4) });
  } catch (error) {
    return handleApiError(error, "No se pudieron generar las preguntas de refuerzo.");
  }
}
