import { NextRequest, NextResponse } from "next/server";
import { scrapeVacancyUrl } from "@/lib/parsers/urlScraper";
import { handleApiError } from "@/lib/apiError";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const url = String(body.url || "").trim();

    if (!url) {
      return NextResponse.json(
        { ok: false, blocked: false, text: "", reason: "Ingresa una URL válida." },
        { status: 400 }
      );
    }

    const result = await scrapeVacancyUrl(url);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, "Error al consultar la URL de la vacante.");
  }
}
