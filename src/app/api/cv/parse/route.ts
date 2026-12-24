import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import { generateStructuredJson } from "@/lib/gemini";
import { parseCvFile } from "@/lib/parsers/fileParser";
import {
  buildParseCvPrompt,
  masterProfileResponseSchema,
} from "@/lib/prompts/parseCvPrompt";
import { MasterProfileSchema, type MasterProfile } from "@/types/master-profile";
import { mergeMasterProfilesSafely } from "@/lib/profileMerge";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    const rawText = String(formData.get("rawText") || "").trim();
    const sourceName = String(formData.get("sourceName") || "CV Pegado Manualmente").trim();
    const mode = String(formData.get("mode") || "merge"); // "merge" | "replace"

    if (files.length === 0 && !rawText) {
      return NextResponse.json(
        { error: "Sube al menos un archivo (PDF/DOCX) o pega el texto de tu CV." },
        { status: 400 }
      );
    }

    const parsedDocs: Array<{
      fileName: string;
      fileType: string;
      text: string;
      photoUrl: string | null;
      photoMimeType: string | null;
    }> = [];

    for (const file of files) {
      const arrayBuf = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const extracted = await parseCvFile(buffer, file.name);
      if (!extracted.text || extracted.text.length < 20) {
        return NextResponse.json(
          {
            error: `No se pudo extraer texto legible de "${file.name}". Si es un PDF escaneado como imagen, copia y pega el texto en el recuadro manual.`,
          },
          { status: 400 }
        );
      }

      const ext = file.name.toLowerCase().endsWith(".pdf")
        ? "pdf"
        : file.name.toLowerCase().endsWith(".docx")
          ? "docx"
          : "text";

      parsedDocs.push({
        fileName: file.name,
        fileType: ext,
        text: extracted.text,
        photoUrl: extracted.photoUrl,
        photoMimeType: extracted.photoMimeType,
      });
    }

    if (rawText) {
      parsedDocs.push({
        fileName: sourceName || "CV Manual",
        fileType: "text",
        text: rawText,
        photoUrl: null,
        photoMimeType: null,
      });
    }

    const existingRecord =
      mode === "merge"
        ? await prisma.masterProfile.findUnique({ where: { id: "default" } })
        : null;
    const existingProfile = existingRecord
      ? (JSON.parse(existingRecord.profileJson) as MasterProfile)
      : null;

    const { systemInstruction, prompt } = buildParseCvPrompt(
      parsedDocs.map((d) => ({ fileName: d.fileName, text: d.text })),
      existingProfile
    );

    const aiParsed = await generateStructuredJson<Omit<MasterProfile, "schemaVersion" | "updatedAt" | "verifiedFacts">>({
      systemInstruction,
      prompt,
      responseSchema: masterProfileResponseSchema,
      temperature: 0.1,
    });

    const newlyExtractedPhoto = parsedDocs.find((d) => d.photoUrl);
    // Keep existing photo on merge if one already exists; only adopt new photo if none set yet or mode === "replace"
    const resolvedPhoto =
      mode === "merge" && existingProfile?.basics.photo.url
        ? existingProfile.basics.photo
        : newlyExtractedPhoto?.photoUrl
          ? {
              url: newlyExtractedPhoto.photoUrl,
              mimeType: newlyExtractedPhoto.photoMimeType,
              includeByDefault: true,
            }
          : existingProfile?.basics.photo ?? {
              url: null,
              mimeType: null,
              includeByDefault: true,
            };

    const validatedProfile =
      mode === "merge" && existingProfile
        ? mergeMasterProfilesSafely(
            {
              ...existingProfile,
              basics: { ...existingProfile.basics, photo: resolvedPhoto },
            },
            aiParsed,
            existingProfile.verifiedFacts ?? [],
            new Date().toISOString()
          )
        : MasterProfileSchema.parse({
            schemaVersion: "1.0.0",
            updatedAt: new Date().toISOString(),
            ...aiParsed,
            basics: {
              ...aiParsed.basics,
              photo: resolvedPhoto,
            },
            verifiedFacts: existingProfile?.verifiedFacts ?? [],
          });

    if (mode === "replace") {
      await prisma.baseDocument.deleteMany();
    }

    for (const doc of parsedDocs) {
      await prisma.baseDocument.create({
        data: {
          fileName: doc.fileName,
          fileType: doc.fileType,
          extractedText: doc.text,
          extractedPhoto: doc.photoUrl,
        },
      });
    }

    await prisma.masterProfile.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        profileJson: JSON.stringify(validatedProfile),
        photoPath: validatedProfile.basics.photo.url,
        isEnriched: false,
      },
      update: {
        profileJson: JSON.stringify(validatedProfile),
        photoPath: validatedProfile.basics.photo.url,
      },
    });

    const allDocs = await prisma.baseDocument.findMany({
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      profile: validatedProfile,
      extractedPhotos: parsedDocs
        .filter((d) => d.photoUrl)
        .map((d) => ({ fileName: d.fileName, url: d.photoUrl })),
      documents: allDocs.map((d) => ({
        id: d.id,
        fileName: d.fileName,
        fileType: d.fileType,
        extractedPhoto: d.extractedPhoto,
        textPreview: d.extractedText.slice(0, 220),
        createdAt: d.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error, "Error al analizar el CV base.");
  }
}
