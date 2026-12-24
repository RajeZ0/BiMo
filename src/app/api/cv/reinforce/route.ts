import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import { generateStructuredJson } from "@/lib/gemini";
import { generateCvResponseSchema } from "@/lib/prompts/generateCvPrompt";
import type { MasterProfile } from "@/types/master-profile";
import type { GeneratedCVPayload, TailoredCV } from "@/types/tailored-cv";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const applicationId = String(body.applicationId || "").trim();
    const currentCv = body.cv as TailoredCV | undefined;
    const confirmedExtraKeywords = Array.isArray(body.confirmedExtraKeywords)
      ? (body.confirmedExtraKeywords as string[]).map((k) => k.trim()).filter(Boolean)
      : [];

    if (!applicationId || !currentCv) {
      return NextResponse.json(
        { error: "Faltan datos del CV para reforzar." },
        { status: 400 }
      );
    }

    const [profileRecord, application] = await Promise.all([
      prisma.masterProfile.findUnique({ where: { id: "default" } }),
      prisma.vacancyApplication.findUnique({ where: { id: applicationId } }),
    ]);

    if (!profileRecord || !application) {
      return NextResponse.json({ error: "No se encontró el perfil o la vacante." }, { status: 404 });
    }

    const profile = JSON.parse(profileRecord.profileJson) as MasterProfile;
    const lang = currentCv.language === "en" ? "en" : "es";

    const systemInstruction = `Eres un reclutador técnico senior y editor experto en optimización ATS (Workday, Greenhouse, Lever, Taleo, LinkedIn).
Refuerza el CV actual del candidato para esta vacante manteniendo 100% VERACIDAD (cero alucinaciones) y 1 sola página sustancial (460–570 palabras).

REGLAS ESTRICTAS DE REFUERZO:
1. SOLO EXPERIENCIA LABORAL REAL EN "experiences": si hay proyectos escolares/académicos metidos en "experiences", muévelos a "projects" (solo si aportan keywords críticas; si no, omítelos). Si el Perfil Maestro tiene 4 o más empleos reales y el CV actual tiene menos de 4, rescata los empleos reales faltantes (total 4–5 empleos, sin inventar fechas ni mover logros de un empleo a otro).
2. CERO MARKDOWN EN TEXTO PLANO: PROHIBIDO poner **, * o # en "summary", "header", "education", "skills", "certifications" o "languages". Solo se permiten **negritas** dentro de los textos de "bullets" (1–2 frases cortas por bullet con métricas o herramientas clave).
3. CERO FRASES DE RELLENO O CLICHÉS: elimina por completo "sólida experiencia", "probada capacidad", "alta demanda", "formación integral", "proactivo", "trabajo en equipo", "pasión por", "ayudé", "apoyé", "responsable de", "encargado de", "participé en", "diversas marcas".
4. IMPACTO AL FRENTE (FÓRMULA GOOGLE XYZ + PATRÓN F): ordena los bullets de cada puesto colocando el logro más fuerte en posición #1, iniciando con verbo fuerte (presente en puesto actual, pasado en concluidos) + métrica real + herramienta exacta de la vacante.
5. TITULAR MAGNÉTICO: "header.targetHeadline" = título exacto del puesto (o más cercano honesto) + 3 especialidades clave separadas por "|".
6. EDUCACIÓN SIN RELLENO: solo carrera, universidad, estatus breve (ej. "Concluido") y fechas.
7. HABILIDADES TÉCNICAS (MÁX. 3 CATEGORÍAS): pon primero los softwares y tecnologías exactas de la vacante confirmadas; elimina obviedades ("Paquetería Office", "Configuración de equipos") y duplicados.
8. CERTIFICACIONES E IDIOMAS Y FECHAS LEGIBLES ("Abr 2026 – Actual", NUNCA "2026-04"): incluye las 3 certificaciones más afines por defecto, y sube a **4 o 5 certificaciones verificadas** cuando la vacante sea de un área donde el candidato tiene múltiples certificaciones relevantes (como Redes y Telecomunicaciones, Infraestructura, Soporte TI, Ciberseguridad o Datos) o pida certificaciones explícitamente, destacando ese respaldo en el Perfil Profesional.
9. KEYWORDS EXTRA CONFIRMADAS: integra de forma natural las keywords listadas en "confirmedExtraKeywords". No inventes ninguna otra ausente en el Perfil Maestro.
10. IDIOMA: mantén el CV estrictamente en "${lang}" y la guía en español.`;

    const prompt = `EMPRESA: ${application.company}
PUESTO: ${application.roleTitle}

DESCRIPCIÓN DE LA VACANTE:
${application.vacancyDescription}

KEYWORDS / SOFTWARES ADICIONALES CONFIRMADOS POR EL CANDIDATO:
${confirmedExtraKeywords.length > 0 ? confirmedExtraKeywords.join(", ") : "Ninguno adicional"}

CV ACTUAL A REFORZAR:
${JSON.stringify(currentCv, null, 2)}

PERFIL MAESTRO VERIFICADO (ÚNICA FUENTE DE VERDAD):
${JSON.stringify(profile, null, 2)}

Devuelve únicamente el JSON estructurado con el CV reforzado y la guía actualizada.`;

    const reinforced = await generateStructuredJson<GeneratedCVPayload>({
      systemInstruction,
      prompt,
      responseSchema: generateCvResponseSchema,
      temperature: 0.2,
    });

    reinforced.cv.language = lang;

    await prisma.vacancyApplication.update({
      where: { id: applicationId },
      data: {
        generatedCvJson: JSON.stringify(reinforced.cv),
        applicationGuideJson: JSON.stringify(reinforced.guide),
      },
    });

    return NextResponse.json({
      cv: reinforced.cv,
      guide: reinforced.guide,
    });
  } catch (error) {
    return handleApiError(error, "No se pudo reforzar el CV.");
  }
}
