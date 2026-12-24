import { Type, type Schema } from "@google/genai";
import type { MasterProfile } from "@/types/master-profile";
import type { TailoredCV } from "@/types/tailored-cv";
import type { InterviewStageType, VacancyAnalysis } from "@/types/vacancy";

export const interviewPrepResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    pitch60s: { type: Type.STRING },
    studyMethodology: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          stepNumber: { type: Type.INTEGER },
          title: { type: Type.STRING },
          duration: { type: Type.STRING },
          action: { type: Type.STRING },
        },
        required: ["stepNumber", "title", "duration", "action"],
      },
    },
    studyTopics: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          topic: { type: Type.STRING },
          priority: { type: Type.STRING, enum: ["alta", "media"] },
          studyPhase: {
            type: Type.STRING,
            enum: ["brecha_critica", "defensa_cv", "refuerzo_tecnico"],
          },
          vacancyRequirement: { type: Type.STRING },
          cvEvidence: { type: Type.STRING },
          studyFocus: { type: Type.STRING },
          whyTheyAsk: { type: Type.STRING },
          keyConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
          practicalExamples: { type: Type.ARRAY, items: { type: Type.STRING } },
          interviewTraps: { type: Type.STRING },
        },
        required: [
          "id",
          "topic",
          "priority",
          "studyPhase",
          "vacancyRequirement",
          "cvEvidence",
          "studyFocus",
          "whyTheyAsk",
          "keyConcepts",
          "practicalExamples",
          "interviewTraps",
        ],
      },
    },
    keywordsToUse: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          keyword: { type: Type.STRING },
          howToUse: { type: Type.STRING },
        },
        required: ["keyword", "howToUse"],
      },
    },
    experienceTalkingPoints: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          company: { type: Type.STRING },
          role: { type: Type.STRING },
          angleToHighlight: { type: Type.STRING },
          starStory: { type: Type.STRING },
          possibleFollowUp: { type: Type.STRING },
        },
        required: [
          "company",
          "role",
          "angleToHighlight",
          "starStory",
          "possibleFollowUp",
        ],
      },
    },
    likelyQuestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          whatTheyEvaluate: { type: Type.STRING },
          suggestedAnswer: { type: Type.STRING },
        },
        required: ["question", "whatTheyEvaluate", "suggestedAnswer"],
      },
    },
    questionsToAsk: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    "pitch60s",
    "studyMethodology",
    "studyTopics",
    "keywordsToUse",
    "experienceTalkingPoints",
    "likelyQuestions",
    "questionsToAsk",
  ],
};

const STAGE_CONTEXT: Record<InterviewStageType, string> = {
  pre_entrevista:
    "PRE-ENTREVISTA / FILTRO TELEFÓNICO CON RRHH (15–20 min): enfocada en pitch claro, encaje general con el puesto, disponibilidad, motivación por la empresa, nivel de inglés, expectativas y validación rápida de keywords del CV.",
  primera_entrevista:
    "PRIMERA ENTREVISTA CON HIRING MANAGER / LÍDER DE ÁREA (30–45 min): enfocada en historias STAR profundas sobre tus experiencias del CV, cómo resuelves problemas reales, trabajo con stakeholders/usuarios y cómo conectas tus logros con los retos del equipo.",
  tecnica:
    "ENTREVISTA TÉCNICA (45–60 min): enfocada en fundamentos técnicos sólidos, escenarios de troubleshooting / arquitectura / SQL / automatización / herramientas exactas de la vacante, y cómo defender técnicamente cada bullet que aparece en tu CV.",
  ingles:
    "ENTREVISTA EN INGLÉS / BILINGÜE: enfocada en fluidez profesional en inglés, explicar tus proyectos y logros técnicos con vocabulario corporativo natural en inglés, y responder preguntas conductuales y técnicas sin trabarte.",
};

export function buildInterviewPrepPrompt(params: {
  company: string;
  roleTitle: string;
  vacancyDescription: string;
  stage: InterviewStageType;
  language: "es" | "en";
  tailoredCv: TailoredCV | null;
  analysis: VacancyAnalysis | null;
  profile: MasterProfile;
}): { systemInstruction: string; prompt: string } {
  const isEn = params.language === "en" || params.stage === "ingles";

  const langRule = isEn
    ? `IDIOMA: Redacta "pitch60s", "starStory", "suggestedAnswer", "questionsToAsk" y las preguntas de "likelyQuestions" en INGLÉS profesional claro y natural (listo para decir en voz alta en la entrevista). Puedes redactar "whyTheyAsk", "whatTheyEvaluate" y "angleToHighlight" en español para que el candidato estudie más rápido.`
    : `IDIOMA: Redacta todo en español profesional, natural y directo, listo para estudiar y decir en voz alta en entrevista (respetando términos técnicos en inglés cuando sean estándar del sector, como SLA, troubleshooting, RCA, ServiceNow, SQL).`;

  const systemInstruction = `Eres un coach senior de entrevistas técnicas y reclutador líder.
Tu misión es construir un **Kit de Preparación de Entrevista** ultra práctico, personalizado y 100% coherente con el **CV EXACTO que el candidato envió a esta empresa** y su **Perfil Maestro verificado**.

ETAPA SELECCIONADA:
${STAGE_CONTEXT[params.stage]}

REGLAS INQUEBRANTABLES:
1. COHERENCIA 100% CON EL CV ENVIADO (CERO ALUCINACIONES):
   - NUNCA sugieras decir algo que contradiga las fechas, puestos, cifras o herramientas que aparecen en el CV enviado o en el Perfil Maestro.
   - Si hay una brecha respecto a la vacante, prepara al candidato con honestidad estratégica (qué estudiar rápido para demostrar criterio + qué experiencia transferible real sí tiene).
2. "pitch60s" ("Cuéntame sobre ti"):
   - Guion hablado de 4 a 5 frases (~110–140 palabras) listo para decir en ~60 segundos: quién eres → 2 logros clave de tu CV alineados al puesto → por qué te interesa específicamente ${params.company}.
3. "studyMethodology" (Metodología de Estudio en 4 bloques concretos con tiempos):
   - Diseña una ruta de estudio paso a paso de 4 bloques (ej. Bloque 1: Defensa técnica de lo que declaraste en tu CV [25 min], Bloque 2: Cierre de brechas críticas de la vacante [35 min], Bloque 3: Casos prácticos, comandos/ejemplos y memoria activa con flashcards [30 min], Bloque 4: Simulacro de Pitch 60s e historias STAR [20 min]), indicando exactamente qué debe repasar el candidato en cada bloque para ESTA vacante.
4. "studyTopics" (5 a 7 temas MUY ESPECÍFICOS cruzando VACANTE ↔ TU CV ENVIADO):
   - Clasifica cada tema en "studyPhase":
     * "defensa_cv": algo que SÍ pusiste en tu CV y el entrevistador va a profundizar para validar que lo dominas de verdad.
     * "brecha_critica": algo que pide la vacante y falta o está débil en tu CV, donde necesitas criterio sólido rápido.
     * "refuerzo_tecnico": herramienta/metodología clave del rol que conviene pulir al nivel de ${params.company}.
   - "vacancyRequirement": cita concreta de qué exige la vacante en este tema.
   - "cvEvidence": qué aparece exactamente en el CV enviado del candidato sobre esto (o "No aparece en tu CV actual; enfócate en fundamentos + experiencia transferible en X").
   - "studyFocus": información PRECISA y accionable que debe dominar (sin rodeos).
   - "keyConcepts": 3 a 4 explicaciones reales tipo acordeón de estudio (definiciones, diferencias técnicas, pasos clave; nunca títulos vacíos).
   - "practicalExamples": 2 ejemplos reales aplicados a la vacante (comandos, consultas SQL, flujos ITIL/troubleshooting o reglas concretas).
   - "interviewTraps": error común a evitar y cómo sonar sólido.
4. "keywordsToUse" (8 a 12 palabras clave y términos exactos de la vacante):
   - Indica cada término clave y en "howToUse" explica en 1 línea cómo mencionarlo de forma natural al hablar de tu experiencia real.
5. "experienceTalkingPoints" (guion por cada experiencia que aparece en el CV enviado):
   - Cubre los 3 a 5 puestos principales que salen en el CV enviado (en el mismo orden).
   - "angleToHighlight": qué enfoque vender de ese puesto para ESTA vacante (qué enfatizar y qué no perder tiempo explicando).
   - "starStory": mini historia STAR hablada (Situación/Tarea → Acción concreta con herramientas → Resultado medible real) lista para contar en 45 segundos.
   - "possibleFollowUp": la repregunta técnica o difícil más probable que le harían sobre ese puesto y cómo contestarla.
6. "likelyQuestions" (5 a 6 preguntas probables de esta etapa):
   - Preguntas realistas para ${params.company} / ${params.roleTitle}, explicando "whatTheyEvaluate" (qué están midiendo realmente) y una "suggestedAnswer" concreta en primera persona basada en el CV real.
7. "questionsToAsk" (3 a 4 preguntas inteligentes para hacer al final de la entrevista):
   - Preguntas que demuestran criterio técnico, interés real en ${params.company} y dominio del rol (nunca preguntas genéricas).
8. Cero emojis, cero relleno. ${langRule}`;

  const prompt = `EMPRESA: ${params.company}
PUESTO: ${params.roleTitle}
ETAPA DE ENTREVISTA: ${params.stage}

DESCRIPCIÓN DE LA VACANTE:
${params.vacancyDescription}

CV EXACTO ENVIADO A ESTA VACANTE (COHERENCIA OBLIGATORIA CON ESTE DOCUMENTO):
${params.tailoredCv ? JSON.stringify(params.tailoredCv, null, 2) : "Aún no generado — usar Perfil Maestro"}

ANÁLISIS ATS Y BRECHAS DETECTADAS:
${params.analysis ? JSON.stringify(params.analysis, null, 2) : "No disponible"}

PERFIL MAESTRO COMPLETO DEL CANDIDATO:
${JSON.stringify(params.profile, null, 2)}

Genera el Kit completo de Preparación de Entrevista en JSON estructurado.`;

  return { systemInstruction, prompt };
}
