import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import { MasterProfileSchema, type MasterProfile } from "@/types/master-profile";

export async function GET() {
  try {
    const [record, docs] = await Promise.all([
      prisma.masterProfile.findUnique({ where: { id: "default" } }),
      prisma.baseDocument.findMany({ orderBy: { createdAt: "desc" } }),
    ]);

    const profile = record ? (JSON.parse(record.profileJson) as MasterProfile) : null;

    return NextResponse.json({
      profile,
      isEnriched: record?.isEnriched ?? false,
      documents: docs.map((d) => ({
        id: d.id,
        fileName: d.fileName,
        fileType: d.fileType,
        extractedPhoto: d.extractedPhoto,
        textPreview: d.extractedText.slice(0, 220),
        createdAt: d.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error, "No se pudo cargar el Perfil Maestro.");
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = MasterProfileSchema.parse({
      ...body.profile,
      updatedAt: new Date().toISOString(),
    });

    const existing = await prisma.masterProfile.findUnique({
      where: { id: "default" },
    });

    const isEnriched =
      typeof body.isEnriched === "boolean"
        ? body.isEnriched
        : existing?.isEnriched ?? false;

    await prisma.masterProfile.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        profileJson: JSON.stringify(parsed),
        photoPath: parsed.basics.photo.url,
        isEnriched,
      },
      update: {
        profileJson: JSON.stringify(parsed),
        photoPath: parsed.basics.photo.url,
        isEnriched,
      },
    });

    return NextResponse.json({ profile: parsed, isEnriched });
  } catch (error) {
    return handleApiError(error, "No se pudo guardar el Perfil Maestro.");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const docId = req.nextUrl.searchParams.get("documentId");
    if (docId) {
      await prisma.baseDocument.delete({ where: { id: docId } });
      return NextResponse.json({ ok: true });
    }

    await prisma.$transaction([
      prisma.masterProfile.deleteMany(),
      prisma.baseDocument.deleteMany(),
    ]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "No se pudo eliminar el registro.");
  }
}
