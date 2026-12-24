import { NextResponse } from "next/server";
import { GeminiConfigError } from "./gemini";

export function handleApiError(error: unknown, fallbackMessage: string) {
  console.error("[API Error]", error);

  if (error instanceof GeminiConfigError) {
    return NextResponse.json(
      { error: error.message, code: "GEMINI_NOT_CONFIGURED" },
      { status: 400 }
    );
  }

  if (error instanceof Error) {
    const msg = error.message || fallbackMessage;
    const isAuth = /api key|unauthorized|401|403|permission_denied/i.test(msg);
    if (isAuth) {
      return NextResponse.json(
        {
          error:
            "Tu GEMINI_API_KEY fue rechazada por Google AI. Verifica que sea válida en .env.local y reinicia el servidor.",
          code: "GEMINI_INVALID_KEY",
        },
        { status: 401 }
      );
    }

    const isOverloaded =
      /503|429|502|504|UNAVAILABLE|OVERLOADED|high demand|RESOURCE_EXHAUSTED|fetch failed|ECONNRESET|ETIMEDOUT/i.test(
        msg
      );
    if (isOverloaded) {
      return NextResponse.json(
        {
          error:
            "Hubo una interrupción temporal de conexión o saturación en Gemini (503 / red). Se reintentó automáticamente; vuelve a intentarlo en unos segundos (tus datos siguen intactos).",
          code: "GEMINI_OVERLOADED",
        },
        { status: 503 }
      );
    }

    return NextResponse.json({ error: msg }, { status: 500 });
  }

  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
