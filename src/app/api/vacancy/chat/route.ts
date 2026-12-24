import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import { generateTextResponse } from "@/lib/gemini";
import type { MasterProfile } from "@/types/master-profile";
import type { VacancyChatMessage } from "@/types/vacancy";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const applicationId = String(body.applicationId || "").trim();
    const message = String(body.message || "").trim();
    const responseLanguage =
      body.responseLanguage === "en" || body.responseLanguage === "es"
        ? (body.responseLanguage as "es" | "en")
        : "auto";

    if (!applicationId || !message) {
      return NextResponse.json(
        { error: "Escribe una pregunta válida sobre la vacante." },
        { status: 400 }
      );
    }

    const [profileRecord, application] = await Promise.all([
      prisma.masterProfile.findUnique({ where: { id: "default" } }),
      prisma.vacancyApplication.findUnique({ where: { id: applicationId } }),
    ]);

    if (!profileRecord) {
      return NextResponse.json({ error: "No existe un Perfil Maestro." }, { status: 400 });
    }
    if (!application) {
      return NextResponse.json({ error: "No se encontró la vacante." }, { status: 404 });
    }

    const profile = JSON.parse(profileRecord.profileJson) as MasterProfile;
    const history: VacancyChatMessage[] = application.chatHistoryJson
      ? JSON.parse(application.chatHistoryJson)
      : [];

    const langRule =
      responseLanguage === "en"
        ? "Responde OBLIGATORIAMENTE en inglés profesional claro y natural."
        : responseLanguage === "es"
          ? "Responde OBLIGATORIAMENTE en español profesional claro y natural."
          : "Responde en el mismo idioma en que el usuario formuló su pregunta (español o inglés).";

    const systemInstruction = `Eres el copiloto de postulación y entrevistas de CV Tailor.
Ayudas al candidato a responder preguntas de formularios de postulación (LinkedIn, Workday, OCC, Indeed), preguntas de filtro de reclutadores, entrevistas técnicas o dudas estratégicas sobre una vacante específica.

REGLAS ESTRICTAS:
1. CERO ALUCINACIONES: Usa ÚNICAMENTE información real y verificada del Perfil Maestro y del CV generado del candidato. Nunca inventes años de experiencia, herramientas, certificaciones ni proyectos.
2. Cuando el usuario pegue una pregunta que le hicieron en una vacante o formulario (ej. "¿Por qué quieres trabajar aquí?", "¿Cuál es tu experiencia con X?", "Cuéntame un reto técnico"), entrega una respuesta directa en primera persona lista para copiar y pegar o decir en entrevista, concreta y orientada a impacto real.
3. Si la pregunta toca una brecha real del candidato (algo en lo que no tiene experiencia directa), redacta una respuesta honesta pero estratégica destacando experiencia transferible, fundamentos sólidos y curva de aprendizaje rápida.
4. Sé conciso, claro, profesional y directo. Sin emojis ni relleno innecesario.
5. ${langRule}`;

    const recentHistory = history
      .slice(-8)
      .map((m) => `${m.role === "user" ? "CANDIDATO" : "ASISTENTE"}: ${m.content}`)
      .join("\n\n");

    const prompt = `VACANTE ACTIVA:
Empresa: ${application.company}
Puesto: ${application.roleTitle}
Descripción:
${application.vacancyDescription}

ANÁLISIS ATS PREVIO:
${application.analysisJson || "No disponible"}

CV ADAPTADO ACTUAL:
${application.generatedCvJson || "Aún no generado"}

PERFIL MAESTRO VERIFICADO DEL CANDIDATO:
${JSON.stringify(profile, null, 2)}

${recentHistory ? `HISTORIAL RECIENTE DE ESTA CONVERSACIÓN:\n${recentHistory}\n\n` : ""}PREGUNTA / CONSULTA DEL CANDIDATO:
${message}`;

    const replyText = await generateTextResponse({
      systemInstruction,
      prompt,
      temperature: 0.35,
    });

    const now = new Date().toISOString();
    const updatedHistory: VacancyChatMessage[] = [
      ...history,
      {
        id: `msg-${crypto.randomBytes(4).toString("hex")}`,
        role: "user",
        content: message,
        createdAt: now,
      },
      {
        id: `msg-${crypto.randomBytes(4).toString("hex")}`,
        role: "assistant",
        content: replyText,
        createdAt: new Date().toISOString(),
      },
    ];

    await prisma.vacancyApplication.update({
      where: { id: applicationId },
      data: { chatHistoryJson: JSON.stringify(updatedHistory) },
    });

    return NextResponse.json({ messages: updatedHistory });
  } catch (error) {
    return handleApiError(error, "No se pudo responder tu pregunta sobre la vacante.");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const applicationId = req.nextUrl.searchParams.get("applicationId");
    if (!applicationId) {
      return NextResponse.json({ error: "Falta applicationId." }, { status: 400 });
    }
    await prisma.vacancyApplication.update({
      where: { id: applicationId },
      data: { chatHistoryJson: JSON.stringify([]) },
    });
    return NextResponse.json({ ok: true, messages: [] });
  } catch (error) {
    return handleApiError(error, "No se pudo limpiar el historial de preguntas.");
  }
}
