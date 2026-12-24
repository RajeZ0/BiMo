import { Type, type Schema } from "@google/genai";
import type { MasterProfile } from "@/types/master-profile";

export const vacancyAnalysisResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    matchScore: { type: Type.INTEGER },
    summary: { type: Type.STRING },
    scoreBreakdown: {
      type: Type.OBJECT,
      properties: {
        technicalSkills: { type: Type.INTEGER },
        experienceRelevance: { type: Type.INTEGER },
        toolsAndStack: { type: Type.INTEGER },
        educationAndLanguages: { type: Type.INTEGER },
      },
      required: [
        "technicalSkills",
        "experienceRelevance",
        "toolsAndStack",
        "educationAndLanguages",
      ],
    },
    matchedKeywords: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          keyword: { type: Type.STRING },
          importance: { type: Type.STRING, enum: ["alta", "media"] },
          evidence: { type: Type.STRING },
        },
        required: ["keyword", "importance", "evidence"],
      },
    },
    missingKeywords: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          keyword: { type: Type.STRING },
          importance: { type: Type.STRING, enum: ["alta", "media"] },
        },
        required: ["keyword", "importance"],
      },
    },
    requiredSoftware: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          importance: { type: Type.STRING, enum: ["obligatorio", "deseable"] },
          status: { type: Type.STRING, enum: ["confirmado", "no_confirmado"] },
          evidence: { type: Type.STRING },
        },
        required: ["name", "importance", "status"],
      },
    },
    strengths: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    gaps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    fitQuestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          questionType: {
            type: Type.STRING,
            enum: ["knockout_keyword", "metric_mining"],
          },
          targetExperienceCompany: { type: Type.STRING, nullable: true },
          requirement: { type: Type.STRING },
          question: { type: Type.STRING },
          whyItMatters: { type: Type.STRING },
          placeholder: { type: Type.STRING },
        },
        required: [
          "id",
          "questionType",
          "requirement",
          "question",
          "whyItMatters",
          "placeholder",
        ],
      },
    },
  },
  required: [
    "matchScore",
    "summary",
    "scoreBreakdown",
    "matchedKeywords",
    "missingKeywords",
    "requiredSoftware",
    "strengths",
    "gaps",
    "fitQuestions",
  ],
};

export function buildAnalyzeVacancyPrompt(
  profile: MasterProfile,
  vacancy: { company: string; roleTitle: string; description: string }
): { systemInstruction: string; prompt: string } {
  const systemInstruction = `Eres un especialista senior en reclutamiento técnico y sistemas ATS.
Compara con total objetividad la vacante proporcionada contra el Perfil Maestro verificado del candidato.

REGLAS ESTRICTAS:
1. Evalúa "matchScore" y cada dimensión de "scoreBreakdown" de 0 a 100 con realismo (no infles ni castigues arbitrariamente).
2. En "matchedKeywords", incluye SOLO palabras clave que realmente tengan evidencia en el Perfil Maestro y cita brevemente dicha evidencia.
3. En "missingKeywords", lista TODOS los requisitos, metodologías, siglas (ej. SLA, KPI, ITIL, PMBOK, Scrum, ETL, CI/CD) y términos exactos que los filtros ATS buscan y que faltan o están ambiguos en el Perfil Maestro.
4. En "requiredSoftware", extrae CADA software, plataforma, sistema, ERP, ITSM, base de datos, nube, lenguaje o paquetería con nombre propio mencionado en la vacante (ej. ServiceNow, Jira, Asana, Microsoft Project, Power BI, Power Automate, SharePoint, SAP, Excel, Active Directory, Zendesk, PostgreSQL, SQL Server, Docker, Git, Linux, Windows Server, AWS, Azure, Python).
   - Marca "status": "confirmado" SOLO si el software aparece explícitamente en el Perfil Maestro (y cita brevemente dónde en "evidence").
   - Marca "status": "no_confirmado" si la vacante lo pide pero no está confirmado en el Perfil Maestro (para que el candidato pueda confirmarlo en 1 clic si realmente lo maneja).
   - Usa el NOMBRE EXACTO del software tal como lo escribe la vacante (los filtros ATS hacen búsqueda literal).
5. En "fitQuestions", genera entre 5 y 7 preguntas QUIRÚRGICAS diseñadas para INSERTAR SUS RESPUESTAS DIRECTAMENTE EN LOS BULLETS DEL CV, divididas en 2 tipos:
   - "knockout_keyword" (3 a 4 preguntas): enfócate en las palabras clave filtro MÁS críticas de la vacante que aún no tienen evidencia clara. Pregunta de forma directa y concreta qué hizo el candidato con esa tecnología/metodología y qué entregable dejó (para ligarlo a una empresa o proyecto real, nunca inventar).
   - "metric_mining" (2 a 3 preguntas): elige las 2 o 3 experiencias más relevantes del candidato para ESTA vacante (coloca el nombre exacto de la empresa en "targetExperienceCompany", ej. "Pfizer" o "COMECYT") y haz preguntas MUY ESPECÍFICAS para extraer métricas reales (horas ahorradas por semana, % de reducción de errores o tiempos, volumen de tickets/usuarios/clientes, tamaño de equipo/stakeholders, SLA cumplido, presupuesto o alcance).
   - En cada "placeholder", da un ejemplo concreto de respuesta estilo CV (con número/entregable).
5. Cero emojis. Redacción directa, profesional y en español.`;

  const prompt = `EMPRESA: ${vacancy.company}
PUESTO: ${vacancy.roleTitle}

DESCRIPCIÓN DE LA VACANTE:
${vacancy.description}

PERFIL MAESTRO DEL CANDIDATO:
${JSON.stringify(profile, null, 2)}

Analiza la compatibilidad ATS y genera las preguntas rápidas de ajuste.`;

  return { systemInstruction, prompt };
}
