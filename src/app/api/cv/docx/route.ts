import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/apiError";
import { generateAtsDocxBuffer } from "@/lib/docx/generateAtsDocx";
import type { TailoredCV } from "@/types/tailored-cv";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const cv = body.cv as TailoredCV | undefined;
    const company = String(body.company || "Vacante").trim();
    const roleTitle = String(body.roleTitle || "CV").trim();

    if (!cv || !cv.header) {
      return NextResponse.json(
        { error: "Datos del CV incompletos para exportar DOCX." },
        { status: 400 }
      );
    }

    const docxBuffer = await generateAtsDocxBuffer(cv);

    const rawFileName = `CV - ${cv.header.fullName || "Candidato"} - ${company} - ${roleTitle}`;
    const safeFileName = rawFileName
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9 _-]/g, "")
      .replace(/\s+/g, "_")
      .slice(0, 90);

    return new NextResponse(new Uint8Array(docxBuffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${safeFileName || "CV_Tailor_ATS"}.docx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error, "No se pudo generar el archivo DOCX.");
  }
}
