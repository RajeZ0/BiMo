import { NextRequest, NextResponse } from "next/server";
import { Type, type Schema } from "@google/genai";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import { generateStructuredJson } from "@/lib/gemini";
import type { MasterProfile } from "@/types/master-profile";
import type { TailoredCV } from "@/types/tailored-cv";
import type {
  InterviewPrepKit,
  InterviewPresentationGuide,
  VacancyAnalysis,
} from "@/types/vacancy";

const presentationGuideSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    openingGreetingScript: { type: Type.STRING },
    companyOverview: {
      type: Type.OBJECT,
      properties: {
        whatTheyDo: { type: Type.STRING },
        roleMission: { type: Type.STRING },
        keyFactsToMention: { type: Type.ARRAY, items: { type: Type.STRING } },
        whyThisCompanyScript: { type: Type.STRING },
      },
      required: [
        "whatTheyDo",
        "roleMission",
        "keyFactsToMention",
        "whyThisCompanyScript",
      ],
    },
    myValuableInfo: {
      type: Type.OBJECT,
      properties: {
        valuePropositionBullets: { type: Type.ARRAY, items: { type: Type.STRING } },
        spokenExperienceStories: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              company: { type: Type.STRING },
              role: { type: Type.STRING },
              script: { type: Type.STRING },
            },
            required: ["company", "role", "script"],
          },
        },
        closingPitchScript: { type: Type.STRING },
      },
      required: [
        "valuePropositionBullets",
        "spokenExperienceStories",
        "closingPitchScript",
      ],
    },
    questionsAboutMe: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          spokenAnswer: { type: Type.STRING },
        },
        required: ["question", "spokenAnswer"],
      },
    },
    questionsToAskCompany: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    "openingGreetingScript",
    "companyOverview",
    "myValuableInfo",
    "questionsAboutMe",
    "questionsToAskCompany",
  ],
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const applicationId = String(body.applicationId || "").trim();

    if (!applicationId) {
      return NextResponse.json({ error: "Falta applicationId." }, { status: 400 });
    }

    const [profileRecord, application] = await Promise.all([
      prisma.masterProfile.findUnique({ where: { id: "default" } }),
      prisma.vacancyApplication.findUnique({ where: { id: applicationId } }),
    ]);

    if (!profileRecord || !application || !application.interviewPrepJson) {
      return NextResponse.json(
        { error: "Primero genera la guía de preparación de esta vacante." },
        { status: 404 }
      );
    }

    const profile = JSON.parse(profileRecord.profileJson) as MasterProfile;
    const prepKit = JSON.parse(application.interviewPrepJson) as InterviewPrepKit;
    const tailoredCv = application.generatedCvJson
      ? (JSON.parse(application.generatedCvJson) as TailoredCV)
      : null;
    const analysis = application.analysisJson
      ? (JSON.parse(application.analysisJson) as VacancyAnalysis)
      : null;

    const isEn = prepKit.language === "en";
    const langInstruction = isEn
      ? "Redacta todos los guiones hablados en inglés natural y profesional (con encabezados o notas de contexto en español solo donde corresponda; preferentemente todo en inglés claro listo para decir en entrevista)."
      : "Redacta TODO en español natural, profesional y directo, 100% listo para decir en voz alta durante la entrevista (conservando términos técnicos estándar en inglés como Active Directory, SCCM, ServiceNow, PowerShell, etc.).";

    const systemInstruction = `Eres un coach ejecutivo de entrevistas técnicas y de RRHH.
Tu misión es redactar una **Guía de Presentación y Guion de Entrevista 100% LISTO PARA DECIR EN PRIMERA PERSONA** para que el candidato se presente con seguridad y claridad ante ${application.company} para la vacante de ${application.roleTitle}.

REGLAS ESTRICTAS (CERO ALUCINACIONES Y CERO CONSEJOS VAGOS):
1. TODO guion debe estar escrito en **PRIMERA PERSONA ("Hola, soy...", "En Pfizer me encargué de...", "Lo que más me atrae de...")**, listo para leer o ensayar en voz alta. PROHIBIDO escribir consejos en segunda persona como "Enfatiza que...", "Menciona tu experiencia..." dentro de los campos de guion.
2. **VERACIDAD ABSOLUTA:** Usa ÚNICAMENTE empresas, fechas, logros, métricas, herramientas, certificaciones, idiomas y estatus educativo reales del CV enviado y el Perfil Maestro.
   - Respeta exactamente el estatus educativo del perfil/CV (por ejemplo, si dice Ingeniero en Computación graduado/concluido, NO escribas "pasante graduado" ni "pasante").
   - Nunca inventes métricas, clientes ni facturación de la empresa si no están en la vacante o en conocimiento público verificable.
3. **ESTRUCTURA REQUERIDA:**
   - "openingGreetingScript": Saludo cordial + presentación profesional de 60 segundos (110–150 palabras) en primera persona conectando tu perfil exacto con lo que busca ${application.company} en ${application.roleTitle}.
   - "companyOverview":
     * "whatTheyDo": Resumen claro y veraz de qué hace ${application.company}, su giro/sector y enfoque operativo (apoyado en la vacante y contexto real de la empresa; si es consultora/servicios TI o empresa privada sin datos públicos masivos, descríbela con precisión sin inventar cifras).
     * "roleMission": Qué problema real viene a resolver este puesto dentro de ${application.company}.
     * "keyFactsToMention": 3 a 5 datos concretos sobre la empresa, el puesto o el proyecto que puedes mencionar naturalmente para demostrar que investigaste y entiendes su operación.
     * "whyThisCompanyScript": Guion natural en primera persona (65–95 palabras) respondiendo a "¿Por qué quieres trabajar en ${application.company} y en este puesto?".
   - "myValuableInfo":
     * "valuePropositionBullets": 5 a 6 datos más valiosos de ti para esta vacante (tus métricas clave, logros, herramientas críticas, certificaciones relevantes, nivel de inglés, ubicación/disponibilidad), redactados como frases cortas y directas en primera persona listas para soltar en la conversación.
     * "spokenExperienceStories": 2 a 4 guiones cortos en primera persona (uno por cada experiencia más relevante del CV enviado, 55–80 palabras cada uno) ya listos para explicar de corrido qué hiciste y qué impacto lograste en esa empresa.
     * "closingPitchScript": Frase de cierre en primera persona (40–65 palabras) para despedirte con seguridad al final de la entrevista reafirmando tu interés y encaje.
   - "questionsAboutMe": 7 a 8 preguntas clave que te harán SOBRE TI en esta entrevista, con su respuesta modelo ya redactada en primera persona lista para decir (70–110 palabras por respuesta). Incluye obligatoriamente:
     1. Trayectoria / por qué estás buscando este siguiente paso profesional.
     2. Tu mayor logro o reto técnico más importante (basado en tu CV real).
     3. Cómo manejas un requerimiento o herramienta de la vacante que aún no dominas al 100% (honesto, mostrando base transferible y curva rápida).
     4. Cuál es tu principal área de oportunidad / debilidad profesional (honesta, madura y con acción concreta de mejora).
     5. Cómo trabajas bajo presión, incidencias críticas o con usuarios/equipos exigentes.
     6. Qué te diferencia de otros candidatos para este puesto en ${application.company}.
     7. Confirmación práctica: modalidad (híbrido/presencial/remoto), ubicación, disponibilidad e idioma inglés (si aplica).
   - "questionsToAskCompany": 4 a 5 preguntas inteligentes formuladas en primera persona, listas para hacerle al entrevistador al final.
4. Cero emojis y cero sintaxis Markdown (** o #). ${langInstruction}`;

    const prompt = `EMPRESA: ${application.company}
PUESTO: ${application.roleTitle}
ETAPA DE ENTREVISTA: ${prepKit.stage}

DESCRIPCIÓN DE LA VACANTE:
${application.vacancyDescription.slice(0, 4200)}

ANÁLISIS DE COINCIDENCIA (FORTALEZAS Y BRECHAS):
${analysis ? JSON.stringify({ matchScore: analysis.matchScore, strengths: analysis.strengths, gaps: analysis.gaps, missingKeywords: analysis.missingKeywords?.slice(0, 8) }, null, 2) : "N/A"}

CV EXACTO ENVIADO POR EL CANDIDATO:
${tailoredCv ? JSON.stringify(tailoredCv, null, 2) : "No generado aún"}

PERFIL MAESTRO COMPLETO (FUENTE DE VERDAD):
${JSON.stringify(
  {
    basics: {
      fullName: profile.basics.fullName,
      headline: profile.basics.headline,
      location: profile.basics.location,
      summaryBase: profile.basics.summaryBase,
    },
    education: profile.education,
    languages: profile.languages,
    certifications: profile.certifications,
    preferences: profile.preferences,
    experiences: profile.experiences,
    verifiedFacts: profile.verifiedFacts?.slice(0, 20),
  },
  null,
  2
)}

Genera la Guía de Presentación y Guion de Entrevista en JSON.`;

    const aiGuide = await generateStructuredJson<
      Omit<InterviewPresentationGuide, "generatedAt">
    >({
      systemInstruction,
      prompt,
      responseSchema: presentationGuideSchema,
      temperature: 0.25,
    });

    const presentationGuide: InterviewPresentationGuide = {
      ...aiGuide,
      generatedAt: new Date().toISOString(),
    };

    const updatedKit: InterviewPrepKit = {
      ...prepKit,
      presentationGuide,
    };

    await prisma.vacancyApplication.update({
      where: { id: applicationId },
      data: { interviewPrepJson: JSON.stringify(updatedKit) },
    });

    return NextResponse.json({
      interviewPrep: updatedKit,
      presentationGuide,
    });
  } catch (error) {
    return handleApiError(error, "No se pudo generar la guía de presentación.");
  }
}
