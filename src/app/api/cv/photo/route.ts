import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import { savePhotoBuffer } from "@/lib/parsers/fileParser";
import { createEmptyMasterProfile, type MasterProfile } from "@/types/master-profile";

const ALLOWED_MIME = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("photo");

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Selecciona una imagen válida." }, { status: 400 });
    }

    if (!ALLOWED_MIME.has(file.type.toLowerCase())) {
      return NextResponse.json(
        { error: "Formato de imagen no permitido. Usa JPG, PNG o WebP." },
        { status: 400 }
      );
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "La imagen excede el tamaño máximo de 5 MB." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await savePhotoBuffer(buffer, file.type);

    const existing = await prisma.masterProfile.findUnique({ where: { id: "default" } });
    const profile: MasterProfile = existing
      ? (JSON.parse(existing.profileJson) as MasterProfile)
      : createEmptyMasterProfile();

    profile.basics.photo = {
      url: saved.url,
      mimeType: saved.mimeType,
      includeByDefault: true,
    };
    profile.updatedAt = new Date().toISOString();

    await prisma.masterProfile.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        profileJson: JSON.stringify(profile),
        photoPath: saved.url,
        isEnriched: false,
      },
      update: {
        profileJson: JSON.stringify(profile),
        photoPath: saved.url,
      },
    });

    return NextResponse.json({ photo: profile.basics.photo, profile });
  } catch (error) {
    return handleApiError(error, "No se pudo guardar la foto de perfil.");
  }
}

export async function DELETE() {
  try {
    const existing = await prisma.masterProfile.findUnique({ where: { id: "default" } });
    if (!existing) {
      return NextResponse.json({ ok: true });
    }
    const profile = JSON.parse(existing.profileJson) as MasterProfile;
    profile.basics.photo = {
      url: null,
      mimeType: null,
      includeByDefault: false,
    };
    profile.updatedAt = new Date().toISOString();

    await prisma.masterProfile.update({
      where: { id: "default" },
      data: {
        profileJson: JSON.stringify(profile),
        photoPath: null,
      },
    });

    return NextResponse.json({ ok: true, profile });
  } catch (error) {
    return handleApiError(error, "No se pudo eliminar la foto.");
  }
}
