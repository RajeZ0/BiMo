import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import {
  generateMultimodalStructuredJson,
  type InlineFilePart,
} from "@/lib/gemini";
import {
  buildImportEvidencePrompt,
  importEvidenceResponseSchema,
} from "@/lib/prompts/importEvidencePrompt";
import {
  type MasterProfile,
  type VerifiedFact,
} from "@/types/master-profile";
import { mergeMasterProfilesSafely } from "@/lib/profileMerge";

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

interface ImportEvidenceResult {
  importSummary: string;
  extractedItems: string[];
  updatedProfile: Omit<MasterProfile, "schemaVersion" | "updatedAt" | "verifiedFacts">;
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const files = formData
      .getAll("files")
      .filter((f): f is File => f instanceof File && f.size > 0);
    const notes = String(formData.get("notes") || "").trim();

    if (files.length === 0 && !notes) {
      return NextResponse.json(
        {
          error:
            "Sube al menos una imagen/PDF (certificados, constancias) o escribe la información que deseas agregar.",
        },
        { status: 400 }
      );
    }

    const record = await prisma.masterProfile.findUnique({ where: { id: "default" } });
    if (!record) {
      return NextResponse.json(
        { error: "Primero carga tu CV base en la Fase 1 para crear el Perfil Maestro." },
        { status: 400 }
      );
    }

    const currentProfile = JSON.parse(record.profileJson) as MasterProfile;
    const inlineFiles: InlineFilePart[] = [];
    const fileNames: string[] = [];

    for (const file of files) {
      const mime = file.type.toLowerCase();
      if (!ALLOWED_MIME.has(mime)) {
        return NextResponse.json(
          {
            error: `El archivo "${file.name}" no tiene un formato admitido. Usa imágenes JPG, PNG, WebP o PDF.`,
          },
          { status: 400 }
        );
      }
      if (file.size > 8 * 1024 * 1024) {
        return NextResponse.json(
          { error: `El archivo "${file.name}" supera el límite de 8 MB.` },
          { status: 400 }
        );
      }
      const buf = Buffer.from(await file.arrayBuffer());
      inlineFiles.push({
        mimeType: mime === "image/jpg" ? "image/jpeg" : mime,
        base64Data: buf.toString("base64"),
      });
      fileNames.push(file.name);
    }

    const { systemInstruction, prompt } = buildImportEvidencePrompt(
      currentProfile,
      notes,
      fileNames
    );

    const aiResult = await generateMultimodalStructuredJson<ImportEvidenceResult>({
      systemInstruction,
      prompt,
      files: inlineFiles,
      responseSchema: importEvidenceResponseSchema,
      temperature: 0.1,
    });

    const now = new Date().toISOString();
    const newFact: VerifiedFact = {
      id: `fact-${crypto.randomBytes(4).toString("hex")}`,
      source: "evidence_import",
      question:
        fileNames.length > 0
          ? `Importación de documentos/imágenes (${fileNames.join(", ")})`
          : "Información adicional agregada al Perfil Maestro",
      answer:
        aiResult.extractedItems.length > 0
          ? aiResult.extractedItems.join(" | ")
          : aiResult.importSummary,
      relatedExperienceId: null,
      confirmedAt: now,
    };

    const merged = mergeMasterProfilesSafely(
      currentProfile,
      aiResult.updatedProfile,
      [...(currentProfile.verifiedFacts || []), newFact],
      now
    );

    await prisma.masterProfile.update({
      where: { id: "default" },
      data: {
        profileJson: JSON.stringify(merged),
        photoPath: merged.basics.photo.url,
        isEnriched: true,
      },
    });

    return NextResponse.json({
      profile: merged,
      isEnriched: true,
      importSummary: aiResult.importSummary,
      extractedItems: aiResult.extractedItems,
    });
  } catch (error) {
    return handleApiError(error, "No se pudo extraer la información de los archivos.");
  }
}
