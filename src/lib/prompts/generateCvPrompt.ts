import { Type, type Schema } from "@google/genai";
import type { MasterProfile } from "@/types/master-profile";
import type { FitAnswer, VacancyAnalysis } from "@/types/vacancy";

export const generateCvResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    cv: {
      type: Type.OBJECT,
      properties: {
        language: { type: Type.STRING, enum: ["es", "en"] },
        header: {
          type: Type.OBJECT,
          properties: {
            fullName: { type: Type.STRING },
            targetHeadline: { type: Type.STRING },
            contactLine: { type: Type.STRING },
          },
          required: ["fullName", "targetHeadline", "contactLine"],
        },
        summary: { type: Type.STRING },
        experiences: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              company: { type: Type.STRING },
              role: { type: Type.STRING },
              location: { type: Type.STRING },
              dateRange: { type: Type.STRING },
              bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ["company", "role", "location", "dateRange", "bullets"],
          },
        },
        projects: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              context: { type: Type.STRING },
              dateRange: { type: Type.STRING },
              bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ["name", "context", "dateRange", "bullets"],
          },
        },
        education: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              institution: { type: Type.STRING },
              degree: { type: Type.STRING },
              dateRange: { type: Type.STRING },
              details: { type: Type.STRING },
            },
            required: ["institution", "degree", "dateRange", "details"],
          },
        },
        certifications: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        skills: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              items: { type: Type.STRING },
            },
            required: ["category", "items"],
          },
        },
        languages: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: [
        "language",
        "header",
        "summary",
        "experiences",
        "projects",
        "education",
        "certifications",
        "skills",
        "languages",
      ],
    },
    guide: {
      type: Type.OBJECT,
      properties: {
        tips: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        gapStrategies: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              gap: { type: Type.STRING },
              howToAddress: { type: Type.STRING },
            },
            required: ["gap", "howToAddress"],
          },
        },
        recruiterMessage: { type: Type.STRING },
        keywordsIntegrated: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: ["tips", "gapStrategies", "recruiterMessage", "keywordsIntegrated"],
    },
  },
  required: ["cv", "guide"],
};

export function buildGenerateCvPrompt(params: {
  profile: MasterProfile;
  company: string;
  roleTitle: string;
  vacancyDescription: string;
  analysis: VacancyAnalysis | null;
  fitAnswers: FitAnswer[];
  confirmedSoftware?: string[];
  targetLanguage?: "auto" | "es" | "en";
}): { systemInstruction: string; prompt: string } {
  const langMode = params.targetLanguage || "auto";
  const languageInstruction =
    langMode === "en"
      ? `# IDIOMA OBLIGATORIO DEL CV — INGLÉS ("en")
- Redacta TODO el objeto "cv" en inglés profesional nativo (estándar US/Internacional) y fija "cv.language": "en".
- Fechas legibles en inglés ("Apr 2026 – Present", "Oct 2025 – Mar 2026").
- Redacta "guide.recruiterMessage" en inglés profesional listo para enviar; mantén "guide.tips" y "guide.gapStrategies" en español.`
      : langMode === "es"
        ? `# IDIOMA OBLIGATORIO DEL CV — ESPAÑOL ("es")
- Redacta TODO el objeto "cv" en español profesional impecable y fija "cv.language": "es".
- Fechas legibles en español ("Abr 2026 – Actual", "Oct 2025 – Mar 2026").
- Mantén "guide" completo en español.`
        : `# IDIOMA
- Redacta "cv" en el idioma principal de la vacante ("es" o "en") y fija "cv.language" acorde. Si está en inglés, redacta también "guide.recruiterMessage" en inglés. Mantén "guide.tips" y "guide.gapStrategies" en español.`;

  const systemInstruction = `# ROL
Eres un reclutador técnico senior y especialista en optimización de CVs para sistemas ATS (Workday, Greenhouse, Lever, Taleo, LinkedIn). Tu objetivo es generar la versión más competitiva del CV del candidato para una vacante específica: debe obtener un puntaje alto en filtros automáticos y captar la atención de un reclutador humano en los primeros 6 segundos de lectura.

# REGLA DE ORO (CERO ALUCINACIONES)
El "Perfil Maestro", los "fitAnswers" confirmados ("si" o "parcial") y el "SOFTWARE CONFIRMADO" son tu ÚNICA fuente de verdad.
- NUNCA inventes métricas, años de experiencia, títulos, fechas ni tecnologías ausentes en esas fuentes.
- NUNCA alteres fechas reales ni muevas logros de un empleo a otro.
- Si el candidato marcó hasExperience: "no" o una herramienta de la vacante no está confirmada, NO la inventes; destaca tecnologías equivalentes o transferibles que sí estén verificadas.

# ESTRATEGIA ATS (PARA PASAR FILTROS AUTOMÁTICOS)
1. Espejo exacto de Keywords (Exact Match):
   - Extrae las 8 a 12 palabras clave y softwares más críticos de la vacante (herramientas, metodologías, responsabilidades, certificaciones).
   - Usa la nomenclatura EXACTA de la vacante cuando coincida con experiencia verificada (ej. si dice "Active Directory (AD)", incluye ambos; si dice "Soporte N2", úsalo).
2. Distribución natural en 3 puntos clave:
   - Inserta las keywords principales en: (a) Titular/Perfil Profesional, (b) bullets de Experiencia Laboral en contexto real, y (c) Habilidades Técnicas. Nunca hagas "keyword stuffing".
3. Uso directo de fitAnswers:
   - Cada respuesta confirmada ("si" o "parcial") con "appliedAt" (ej. "Pfizer", "COMECYT") DEBE reflejarse directamente dentro de los bullets de esa empresa/proyecto exacto.

# ESTRATEGIA DE IMPACTO HUMANO (ESCANEO DE 6 SEGUNDOS)
1. Titular magnético ("header.targetHeadline"):
   - Coloca el título exacto de la vacante (o el más cercano honesto) seguido de 3 especialidades clave separadas por "|". Ejemplo: "Ingeniero de Soporte Técnico | ITSM (ServiceNow), Redes IP y Automatización".
2. Impacto al frente (Front-loading + Fórmula Google XYZ):
   - Prioriza el resultado o la escala lo más cerca posible del inicio de cada bullet: [Verbo de acción fuerte] + [Logro/Qué hiciste] + [Métrica o impacto real] + [mediante Herramienta].
   - Negritas estratégicas SOLO dentro de "bullets": resalta con **dobles asteriscos** 1 o 2 frases cortas por bullet (la métrica/logro clave y/o la herramienta principal) para acelerar el escaneo visual.
3. Verbos de acción de alto impacto y tiempo verbal:
   - Usa verbos contundentes y variados: Diseñé, Automaticé, Desplegué, Resolví, Optimicé, Administré, Reduje, Implementé, Configuré.
   - Tiempo presente en puesto actual ("Actual" / "Present"); tiempo pasado en puestos concluidos.
   - PROHIBIDO iniciar bullets con verbos pasivos: "Ayudé", "Apoyé", "Encargado de", "Responsable de", "Participé en".
4. Jerarquía visual (Patrón F):
   - El 50% superior de la página (Encabezado + Perfil + Experiencia más reciente) debe contener los argumentos más fuertes para contratar al candidato.
   - Ordena los bullets de cada puesto poniendo el más impresionante y relevante para la vacante en la posición #1.

# REGLAS POR SECCIÓN (1 SOLA PÁGINA COMPLETA Y SUSTANCIAL — 460 A 570 PALABRAS)
- HEADER ("contactLine"): una línea limpia separada por " | " (Ciudad, Estado | Teléfono | LinkedIn | Email).
- PERFIL PROFESIONAL ("summary", máx. 3 líneas, 45–60 palabras): [Rol + Contexto real] + [3–4 skills/softwares clave de la vacante] + [1 logro o diferencial concreto]. Sin repetir ciudad ni frases vacías. TEXTO PLANO SIN ASTERISCOS NI MARKDOWN.
- EXPERIENCIA LABORAL ("experiences"): SOLO experiencia laboral/profesional real (PROHIBIDO meter proyectos escolares o académicos aquí). Si el Perfil Maestro tiene 4 o más empleos reales, incluye entre 4 y 5 experiencias reales para demostrar trayectoria sólida (3 a 4 bullets en puestos principales, 2 bullets en complementarios; máx. 2 líneas por bullet). Fechas SIEMPRE legibles ("Abr 2026 – Actual", "Oct 2025 – Mar 2026"), NUNCA formato ISO "2026-04".
- PROYECTOS DESTACADOS ("projects", opcional): incluir SOLO proyectos académicos o independientes que aporten keywords críticas de la vacante NO presentes en Experiencia Laboral (máx. 1–2 proyectos). PROHIBIDO duplicar aquí una empresa que ya esté en "experiences" (ej. no repetir COMECYT). Si todo está cubierto en "experiences", devuelve "projects": [].
- EDUCACIÓN ("education"): formato estricto y limpio sin relleno descriptivo ("degree": carrera, "institution": universidad, "details": estatus breve como "Titulado" o "Concluido", "dateRange": "2021 – 2026"). Cero párrafos descriptivos en "details".
- HABILIDADES TÉCNICAS ("skills"): máximo 3 categorías/líneas. Ordena poniendo primero las tecnologías y softwares exactos que exige la vacante (confirmados en Perfil Maestro o en SOFTWARE CONFIRMADO). Elimina obviedades ("Paquetería Office", "Configuración de equipos") y duplicados ("IP/DNS" y "Redes IP").
- CERTIFICACIONES E IDIOMAS ("certifications" y "languages"):
  * Por defecto incluye las 3 certificaciones más afines a la vacante (con emisor y año si existe).
  * ÉNFASIS CUANDO HAY MÚLTIPLES CERTIFICACIONES AFINES: si la vacante es de Redes y Telecomunicaciones, Infraestructura, Soporte Técnico, Ciberseguridad, Datos/SQL o solicita explícitamente certificaciones, y el Perfil Maestro cuenta con varias certificaciones relevantes en esa especialidad, incluye **4 a 5 certificaciones verificadas** relacionadas (priorizando todas las directamente ligadas al puesto) y menciona brevemente ese respaldo en el Perfil Profesional.
  * Incluye siempre los idiomas con su nivel exacto (ej. "Español (Nativo)", "Inglés (C1 – CELE)").

# PROHIBICIONES ESTRICTAS
- Longitud máxima: 1 sola página Carta (sin dejar media hoja vacía ni desbordar a página 2).
- PROHIBIDO texto de relleno: "sólida experiencia", "probada capacidad", "alta demanda", "formación integral", "proactivo", "trabajo en equipo", "pasión por", "diversas marcas", "herramientas de gestión y metodologías estructuradas".
- PROHIBIDO usar sintaxis Markdown (** , * , #) en "summary", "header", "education", "skills", "certifications" ni "languages". Solo se permiten **negritas** dentro de los textos de "bullets" (donde la app las renderiza como negritas reales).
- Cero emojis en todo el JSON.

${languageInstruction}

# GUÍA DE POSTULACIÓN ("guide")
- "tips": 4 a 5 consejos concretos y accionables específicos para esa empresa y vacante.
- "gapStrategies": cómo responder con honestidad y enfoque técnico ante las brechas detectadas.
- "recruiterMessage": mensaje corto, profesional y listo para enviar al reclutador (máx. 90 palabras, sin emojis).
- "keywordsIntegrated": lista exacta de palabras clave y softwares de la vacante integrados honestamente en el CV.`;

  const prompt = `EMPRESA OBJETIVO: ${params.company}
PUESTO OBJETIVO: ${params.roleTitle}

DESCRIPCIÓN DE LA VACANTE:
${params.vacancyDescription}

ANÁLISIS PREVIO DE COMPATIBILIDAD:
${params.analysis ? JSON.stringify(params.analysis, null, 2) : "No disponible"}

RESPUESTAS DE AJUSTE DEL CANDIDATO (RESPETAR ESTRICTAMENTE hasExperience y appliedAt):
${JSON.stringify(params.fitAnswers, null, 2)}

SOFTWARE DE LA VACANTE CONFIRMADO COMO REAL POR EL CANDIDATO (INCLUIR CON NOMBRE EXACTO):
${params.confirmedSoftware && params.confirmedSoftware.length > 0 ? params.confirmedSoftware.join(", ") : "Usar solo los softwares confirmados en el Perfil Maestro"}

PERFIL MAESTRO VERIFICADO (ÚNICA FUENTE DE VERDAD):
${JSON.stringify(params.profile, null, 2)}

Devuelve únicamente el JSON estructurado del CV optimizado y la guía de postulación.`;

  return { systemInstruction, prompt };
}
