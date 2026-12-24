import { Type, type Schema } from "@google/genai";
import type { MasterProfile } from "@/types/master-profile";
import { masterProfileResponseSchema } from "./parseCvPrompt";

export const importEvidenceResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    importSummary: { type: Type.STRING },
    extractedItems: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    updatedProfile: masterProfileResponseSchema,
  },
  required: ["importSummary", "extractedItems", "updatedProfile"],
};

export function buildImportEvidencePrompt(
  currentProfile: MasterProfile,
  userNotes: string,
  fileNames: string[]
): { systemInstruction: string; prompt: string } {
  const systemInstruction = `Eres un especialista en extracción documental y gestión de Perfiles Maestros ATS para CV Tailor.
Recibes el Perfil Maestro actual del candidato junto con una o varias imágenes/PDFs (certificaciones, constancias, diplomas, badges de DataCamp/Cisco/Coursera/Udemy/Santander, certificados de inglés, capturas de proyectos o notas) y/o texto libre.

TU TRABAJO:
1. Lee con precisión TODO el contenido visible en cada imagen, PDF y nota proporcionada.
2. Extrae y fusiona en "updatedProfile" TODA la información nueva verificada:
   - "certifications": nombre exacto del curso/certificación, institución emisora ("issuer") y fecha/año si aparece en el documento ("date"). NO dupliques certificaciones ya existentes; si una certificación existente no tenía fecha y la imagen sí la trae, complétala.
   - "skills": agrega tecnologías, herramientas o competencias demostradas por las certificaciones o notas en las categorías adecuadas, sin duplicados.
   - "languages": si se adjunta un certificado de idioma (ej. CELE, TOEFL, IELTS, Cambridge), actualiza el nivel exacto y notas.
   - "projects" / "experiences" / "education": si el usuario subió constancias laborales, proyectos o kardex, incorpóralos sin borrar ni perder nada de lo que ya estaba en el Perfil Maestro.
3. CERO ALUCINACIONES: conserva íntegra toda la información previa del Perfil Maestro y agrega SOLO lo que aparezca explícitamente en las imágenes/PDFs/notas.
4. En "extractedItems", devuelve una lista corta y clara de cada elemento detectado (ej. "Certificación: Python Intermedio — DataCamp (2024)").
5. En "importSummary", escribe un resumen de 1 a 2 líneas de lo que se agregó o actualizó. Cero emojis.`;

  const prompt = `PERFIL MAESTRO ACTUAL (CONSERVAR ÍNTEGRAMENTE Y ENRIQUECER):
${JSON.stringify(currentProfile, null, 2)}

ARCHIVOS ADJUNTOS (${fileNames.length}):
${fileNames.length > 0 ? fileNames.join(", ") : "Ninguno"}

NOTAS O INFORMACIÓN ADICIONAL DEL USUARIO:
${userNotes || "(Sin texto adicional — analiza únicamente las imágenes/documentos adjuntos)"}

Analiza todas las imágenes/PDFs y notas, actualiza el Perfil Maestro sin duplicados y devuelve el JSON estructurado.`;

  return { systemInstruction, prompt };
}
