import { Type, type Schema } from "@google/genai";
import type { EnrichmentAnswer, MasterProfile } from "@/types/master-profile";
import { masterProfileResponseSchema } from "./parseCvPrompt";

export const interviewQuestionsResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    diagnosticSummary: { type: Type.STRING },
    detectedGaps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          category: {
            type: Type.STRING,
            enum: ["roles", "metricas", "herramientas", "logistica", "datos_faltantes"],
          },
          question: { type: Type.STRING },
          context: { type: Type.STRING },
          placeholder: { type: Type.STRING },
          relatedExperienceId: { type: Type.STRING, nullable: true },
          priority: { type: Type.STRING, enum: ["alta", "media"] },
        },
        required: ["id", "category", "question", "context", "placeholder", "priority"],
      },
    },
  },
  required: ["diagnosticSummary", "detectedGaps", "questions"],
};

export function buildInterviewPrompt(profile: MasterProfile): {
  systemInstruction: string;
  prompt: string;
} {
  const systemInstruction = `Eres un coach de carrera especializado en optimización de CVs para ATS.
Tu tarea es auditar el Perfil Maestro inicial del candidato y formular entre 6 y 9 preguntas concretas, útiles y fáciles de responder para enriquecer su Perfil Maestro ANTES de postularse a vacantes.

DEBE CUBRIR ESTAS ÁREAS (priorizando lo que falte en el JSON):
1. "datos_faltantes": fechas faltantes en experiencias/certificaciones, teléfonos incompletos o ambiguos, nivel real de idiomas (ej. MCER B1/B2).
2. "roles": áreas o puestos objetivo a los que desea postularse (ej. Soporte TI, Desarrollo Full Stack, Datos/Automatización, Calidad).
3. "metricas": logros cuantificables reales en sus experiencias o proyectos clave (volumen de usuarios, tickets, tiempo ahorrado, entregables, cobertura).
4. "herramientas": tecnologías, sistemas, metodologías (ITIL, Scrum, Active Directory, SQL, etc.) usadas realmente que no estén detalladas.
5. "logistica": modalidad preferida (presencial, híbrido, remoto), disponibilidad de horario/incorporación y disponibilidad para viajar o reubicarse.

REGLAS:
- Sé directo, profesional y conciso. Cero emojis.
- REVISA SIEMPRE "verifiedFacts", "certifications", "experiences" y "preferences" antes de preguntar: NUNCA vuelvas a preguntar datos que ya fueron respondidos previamente en entrevistas o en vacantes anteriores (source: "phase3_vacancy_fit" o "evidence_import").
- Cada pregunta debe incluir un "context" breve explicando por qué ayuda al ATS o al reclutador, y un "placeholder" con ejemplo concreto de cómo responder.
- Si una pregunta se refiere a una experiencia específica, coloca su "id" en "relatedExperienceId".`;

  const prompt = `Audita este Perfil Maestro actual y genera las preguntas de enriquecimiento más valiosas:\n\n${JSON.stringify(
    profile,
    null,
    2
  )}`;

  return { systemInstruction, prompt };
}

export const consolidateProfileResponseSchema: Schema = masterProfileResponseSchema;

export function buildConsolidatePrompt(
  currentProfile: MasterProfile,
  answers: EnrichmentAnswer[]
): { systemInstruction: string; prompt: string } {
  const systemInstruction = `Eres un editor estricto de Perfiles Maestros para CV Tailor.
Recibes el Perfil Maestro actual y las respuestas reales que dio el candidato en la entrevista de enriquecimiento.
Tu trabajo es devolver el Perfil Maestro actualizado incorporando ÚNICAMENTE los hechos confirmados en las respuestas.

REGLAS ESTRICTAS:
1. CERO ALUCINACIONES: No inventes cifras ni fechas que el candidato no haya escrito.
2. Si el candidato omitió una pregunta o dijo que no aplica, deja esa parte intacta.
3. Integra métricas reales en "achievements" (con verified: true), fechas faltantes en sus experiencias, herramientas en "technologies" y "skills", y preferencias (roles objetivo, modalidad, reubicación, viajes, disponibilidad) en "preferences".
4. Conserva toda la información previa válida que no contradiga las nuevas respuestas.
5. Sin emojis.`;

  const validAnswers = answers.filter((a) => !a.skipped && a.answer.trim().length > 0);

  const prompt = `PERFIL MAESTRO ACTUAL:
${JSON.stringify(currentProfile, null, 2)}

RESPUESTAS VERIFICADAS DEL CANDIDATO:
${JSON.stringify(validAnswers, null, 2)}

Devuelve el Perfil Maestro consolidado y actualizado en JSON.`;

  return { systemInstruction, prompt };
}
