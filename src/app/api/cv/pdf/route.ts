import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import { generateAtsPdfBytes } from "@/lib/pdf/generateAtsPdf";
import type { MasterProfile } from "@/types/master-profile";
import type { PhotoLayout, TailoredCV } from "@/types/tailored-cv";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const cv = body.cv as TailoredCV | undefined;
    const company = String(body.company || "Vacante").trim();
    const roleTitle = String(body.roleTitle || "CV").trim();
    const includePhoto = Boolean(body.includePhoto);
    const photoLayout = (body.photoLayout || null) as PhotoLayout | null;
    const layoutDensity = body.layoutDensity === "compact" ? "compact" : "standard";

    if (!cv || !cv.header) {
      return NextResponse.json({ error: "Datos del CV incompletos para exportar PDF." }, { status: 400 });
    }

    let photoUrl: string | null = body.photoUrl ? String(body.photoUrl) : null;
    if (!photoUrl && includePhoto) {
      const record = await prisma.masterProfile.findUnique({ where: { id: "default" } });
      if (record) {
        const profile = JSON.parse(record.profileJson) as MasterProfile;
        photoUrl = profile.basics.photo.url;
      }
    }

    const pdfBytes = await generateAtsPdfBytes({
      cv,
      photoUrl,
      includePhoto,
      photoLayout,
      layoutDensity,
    });

    const rawFileName = `CV - ${cv.header.fullName || "Candidato"} - ${company} - ${roleTitle}`;
    const safeFileName = rawFileName
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9 _-]/g, "")
      .replace(/\s+/g, "_")
      .slice(0, 90);

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeFileName || "CV_Tailor_ATS"}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error, "No se pudo generar el archivo PDF.");
  }
}
