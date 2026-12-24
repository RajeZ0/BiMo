import { GoogleGenAI, type Schema } from "@google/genai";

export class GeminiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiConfigError";
  }
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key.length > 10 && !key.startsWith("tu_api_key"));
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiConfigError(
      "GEMINI_API_KEY no está configurada. Agrega tu clave en el archivo .env.local y reinicia el servidor."
    );
  }
  return new GoogleGenAI({ apiKey });
}

export function getGeminiModelName(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash";
}

function getFallbackModels(primary: string): string[] {
  const candidates = [
    primary,
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
  ];
  return Array.from(new Set(candidates));
}

function isTransientCapacityError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const anyErr = err as { status?: number; code?: number | string; message?: string; cause?: { code?: string } };
  const status = anyErr.status ?? anyErr.code;
  const causeCode = anyErr.cause?.code || "";
  const msg = String(anyErr.message || "");
  return (
    status === 503 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    status === 404 ||
    /ECONNRESET|ETIMEDOUT|ENOTFOUND|UND_ERR|EAI_AGAIN/i.test(String(causeCode)) ||
    /503|429|502|504|UNAVAILABLE|OVERLOADED|high demand|RESOURCE_EXHAUSTED|try again later|fetch failed|network|socket|timeout/i.test(
      msg
    )
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface StructuredCallOptions {
  systemInstruction: string;
  prompt: string;
  responseSchema: Schema;
  temperature?: number;
}

export async function generateStructuredJson<T>({
  systemInstruction,
  prompt,
  responseSchema,
  temperature = 0.2,
}: StructuredCallOptions): Promise<T> {
  const ai = getGeminiClient();
  const models = getFallbackModels(getGeminiModelName());
  let lastError: unknown = null;

  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const model = models[mIdx];
    const maxAttempts = mIdx === 0 ? 2 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction,
            temperature,
            responseMimeType: "application/json",
            responseSchema,
          },
        });

        const text = response.text;
        if (!text) {
          throw new Error("Gemini devolvió una respuesta vacía.");
        }

        try {
          return JSON.parse(text) as T;
        } catch {
          const cleaned = text
            .replace(/^```json\s*/i, "")
            .replace(/^```\s*/i, "")
            .replace(/\s*```$/, "")
            .trim();
          return JSON.parse(cleaned) as T;
        }
      } catch (err) {
        lastError = err;
        if (isTransientCapacityError(err)) {
          console.warn(
            `[Gemini] Modelo ${model} saturado o no disponible (intento ${attempt}/${maxAttempts}), reintentando/cambiando de modelo...`
          );
          await sleep(attempt * 900);
          continue;
        }
        throw err;
      }
    }
  }

  throw lastError ?? new Error("Los modelos de Gemini están temporalmente saturados.");
}

export interface InlineFilePart {
  mimeType: string;
  base64Data: string;
}

interface MultimodalStructuredCallOptions {
  systemInstruction: string;
  prompt: string;
  files: InlineFilePart[];
  responseSchema: Schema;
  temperature?: number;
}

export async function generateMultimodalStructuredJson<T>({
  systemInstruction,
  prompt,
  files,
  responseSchema,
  temperature = 0.1,
}: MultimodalStructuredCallOptions): Promise<T> {
  const ai = getGeminiClient();
  const models = getFallbackModels(getGeminiModelName());
  let lastError: unknown = null;

  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [
    ...files.map((f) => ({
      inlineData: {
        mimeType: f.mimeType,
        data: f.base64Data,
      },
    })),
    { text: prompt },
  ];

  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const model = models[mIdx];
    const maxAttempts = mIdx === 0 ? 2 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [{ role: "user", parts }],
          config: {
            systemInstruction,
            temperature,
            responseMimeType: "application/json",
            responseSchema,
          },
        });

        const text = response.text;
        if (!text) {
          throw new Error("Gemini devolvió una respuesta vacía.");
        }

        try {
          return JSON.parse(text) as T;
        } catch {
          const cleaned = text
            .replace(/^```json\s*/i, "")
            .replace(/^```\s*/i, "")
            .replace(/\s*```$/, "")
            .trim();
          return JSON.parse(cleaned) as T;
        }
      } catch (err) {
        lastError = err;
        if (isTransientCapacityError(err)) {
          await sleep(attempt * 900);
          continue;
        }
        throw err;
      }
    }
  }

  throw lastError ?? new Error("Los modelos de Gemini están temporalmente saturados.");
}

interface TextCallOptions {
  systemInstruction: string;
  prompt: string;
  temperature?: number;
}

export async function generateTextResponse({
  systemInstruction,
  prompt,
  temperature = 0.35,
}: TextCallOptions): Promise<string> {
  const ai = getGeminiClient();
  const models = getFallbackModels(getGeminiModelName());
  let lastError: unknown = null;

  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const model = models[mIdx];
    const maxAttempts = mIdx === 0 ? 2 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction,
            temperature,
          },
        });

        const text = response.text?.trim();
        if (!text) {
          throw new Error("Gemini devolvió una respuesta vacía.");
        }
        return text;
      } catch (err) {
        lastError = err;
        if (isTransientCapacityError(err)) {
          await sleep(attempt * 900);
          continue;
        }
        throw err;
      }
    }
  }

  throw lastError ?? new Error("Los modelos de Gemini están temporalmente saturados.");
}
