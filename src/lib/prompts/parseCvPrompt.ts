import { Type, type Schema } from "@google/genai";
import type { MasterProfile } from "@/types/master-profile";

export const masterProfileResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    basics: {
      type: Type.OBJECT,
      properties: {
        fullName: { type: Type.STRING },
        headline: { type: Type.STRING },
        email: { type: Type.STRING },
        phone: { type: Type.STRING },
        location: {
          type: Type.OBJECT,
          properties: {
            city: { type: Type.STRING },
            state: { type: Type.STRING },
            country: { type: Type.STRING },
          },
          required: ["city", "state", "country"],
        },
        links: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              url: { type: Type.STRING },
            },
            required: ["label", "url"],
          },
        },
        summaryBase: { type: Type.STRING },
      },
      required: ["fullName", "headline", "email", "phone", "location", "links", "summaryBase"],
    },
    preferences: {
      type: Type.OBJECT,
      properties: {
        targetRoles: { type: Type.ARRAY, items: { type: Type.STRING } },
        workModalities: { type: Type.ARRAY, items: { type: Type.STRING } },
        willingToRelocate: { type: Type.BOOLEAN, nullable: true },
        willingToTravel: { type: Type.BOOLEAN, nullable: true },
        availability: { type: Type.STRING },
        preferredLanguages: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ["targetRoles", "workModalities", "availability", "preferredLanguages"],
    },
    experiences: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          company: { type: Type.STRING },
          role: { type: Type.STRING },
          employmentType: { type: Type.STRING, nullable: true },
          location: { type: Type.STRING, nullable: true },
          startDate: { type: Type.STRING, nullable: true },
          endDate: { type: Type.STRING, nullable: true },
          isCurrent: { type: Type.BOOLEAN },
          summary: { type: Type.STRING },
          responsibilities: { type: Type.ARRAY, items: { type: Type.STRING } },
          achievements: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                description: { type: Type.STRING },
                metric: { type: Type.STRING, nullable: true },
                verified: { type: Type.BOOLEAN },
              },
              required: ["description", "verified"],
            },
          },
          technologies: { type: Type.ARRAY, items: { type: Type.STRING } },
          domains: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          "id",
          "company",
          "role",
          "isCurrent",
          "summary",
          "responsibilities",
          "achievements",
          "technologies",
          "domains",
        ],
      },
    },
    projects: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          name: { type: Type.STRING },
          organization: { type: Type.STRING, nullable: true },
          role: { type: Type.STRING, nullable: true },
          startDate: { type: Type.STRING, nullable: true },
          endDate: { type: Type.STRING, nullable: true },
          description: { type: Type.STRING },
          achievements: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                description: { type: Type.STRING },
                metric: { type: Type.STRING, nullable: true },
                verified: { type: Type.BOOLEAN },
              },
              required: ["description", "verified"],
            },
          },
          technologies: { type: Type.ARRAY, items: { type: Type.STRING } },
          url: { type: Type.STRING, nullable: true },
        },
        required: ["id", "name", "description", "achievements", "technologies"],
      },
    },
    education: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          institution: { type: Type.STRING },
          degree: { type: Type.STRING },
          status: { type: Type.STRING },
          statusDetail: { type: Type.STRING, nullable: true },
          startDate: { type: Type.STRING, nullable: true },
          endDate: { type: Type.STRING, nullable: true },
          gpa: { type: Type.STRING, nullable: true },
          relevantCoursework: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ["id", "institution", "degree", "status", "relevantCoursework"],
      },
    },
    certifications: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          name: { type: Type.STRING },
          issuer: { type: Type.STRING },
          date: { type: Type.STRING, nullable: true },
        },
        required: ["id", "name", "issuer"],
      },
    },
    skills: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          items: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ["category", "items"],
      },
    },
    languages: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          language: { type: Type.STRING },
          level: { type: Type.STRING },
          notes: { type: Type.STRING, nullable: true },
        },
        required: ["language", "level"],
      },
    },
  },
  required: [
    "basics",
    "preferences",
    "experiences",
    "projects",
    "education",
    "certifications",
    "skills",
    "languages",
  ],
};

export function buildParseCvPrompt(
  documents: Array<{ fileName: string; text: string }>,
  existingProfile: MasterProfile | null
): { systemInstruction: string; prompt: string } {
  const systemInstruction = `Eres un experto en análisis y estructuración de currículums (ATS y RRHH).
Tu trabajo es extraer y estructurar en JSON limpio toda la información verídica contenida en uno o varios CVs proporcionados por el usuario.

REGLAS ESTRICTAS:
1. CERO ALUCINACIONES: Nunca inventes fechas, empresas, métricas, cursos, herramientas ni logros que no aparezcan explícitamente en el texto.
2. Si una experiencia o certificación no tiene fecha, deja startDate/endDate/date en null.
3. Si se entregan múltiples CVs o un Perfil Maestro previo, FUSIONA la información sin duplicar experiencias, proyectos, educación ni habilidades. Conserva el mayor nivel de detalle real de cada fuente.
4. Genera IDs cortos y estables en minúsculas tipo "exp-pfizer", "proj-comecyt", "edu-uaemex", "cert-cisco".
5. No uses emojis en ningún campo.
6. Extrae logros medibles reales en "achievements" cuando aparezcan números o entregables concretos (ej. "2 soluciones de datos", "125 municipios").
7. Normaliza las habilidades en categorías limpias y sin duplicados.`;

  const docsBlock = documents
    .map(
      (doc, idx) =>
        `=== DOCUMENTO ${idx + 1}: ${doc.fileName} ===\n${doc.text}\n=== FIN DOCUMENTO ${idx + 1} ===`
    )
    .join("\n\n");

  const existingBlock = existingProfile
    ? `\nPERFIL MAESTRO PREVIO (conservar y fusionar sin perder datos verificados):\n${JSON.stringify(
        existingProfile,
        null,
        2
      )}\n`
    : "";

  const prompt = `${existingBlock}\nAnaliza el/los siguiente(s) CV(s) y devuelve el JSON estructurado completo del Perfil Maestro:\n\n${docsBlock}`;

  return { systemInstruction, prompt };
}
