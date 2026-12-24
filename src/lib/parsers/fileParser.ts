import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import mammoth from "mammoth";
import JSZip from "jszip";
import { extractText } from "unpdf";
import { PDFDocument, PDFName, PDFNumber, PDFRawStream } from "pdf-lib";

export interface ExtractedDocument {
  text: string;
  photoUrl: string | null;
  photoMimeType: string | null;
}

const UPLOADS_DIR = path.join(process.cwd(), "public", "uploads");

async function ensureUploadsDir() {
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
}

export async function savePhotoBuffer(
  buffer: Buffer,
  mimeType: string
): Promise<{ url: string; mimeType: string }> {
  await ensureUploadsDir();
  const extMap: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };
  const ext = extMap[mimeType.toLowerCase()] || "jpg";
  const fileName = `photo-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
  const fullPath = path.join(UPLOADS_DIR, fileName);
  await fs.writeFile(fullPath, buffer);
  return {
    url: `/uploads/${fileName}`,
    mimeType: mimeType.toLowerCase(),
  };
}

// Minimal pure-Node PNG encoder for RGB/RGBA PDF FlateDecode image streams
function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeRawRgbToPng(rawRgb: Buffer, width: number, height: number, channels: 3 | 4): Buffer | null {
  const rowBytes = width * channels;
  if (rawRgb.length < rowBytes * height) return null;

  const scanlines = Buffer.alloc((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    const destOffset = y * (rowBytes + 1);
    scanlines[destOffset] = 0; // filter type 0 (None)
    rawRgb.copy(scanlines, destOffset + 1, y * rowBytes, (y + 1) * rowBytes);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = channels === 4 ? 6 : 2; // color type: 2=RGB, 6=RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(scanlines);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    signature,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", compressed),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]);
}

async function extractPhotoFromPdf(buffer: Buffer): Promise<{ url: string; mimeType: string } | null> {
  try {
    const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
    const candidates: Array<{
      data: Buffer;
      mimeType: string;
      score: number;
    }> = [];

    for (const [, obj] of pdfDoc.context.enumerateIndirectObjects()) {
      if (!(obj instanceof PDFRawStream)) continue;
      const dict = obj.dict;
      const subtype = dict.get(PDFName.of("Subtype"));
      if (subtype !== PDFName.of("Image")) continue;

      const widthObj = dict.get(PDFName.of("Width"));
      const heightObj = dict.get(PDFName.of("Height"));
      const width = widthObj instanceof PDFNumber ? widthObj.asNumber() : 0;
      const height = heightObj instanceof PDFNumber ? heightObj.asNumber() : 0;

      // Skip tiny icons or huge full-page scans
      if (width < 70 || height < 70) continue;
      const aspect = width / height;
      if (aspect < 0.45 || aspect > 1.8) continue;

      const filterObj = dict.get(PDFName.of("Filter"));
      const filterStr = filterObj ? filterObj.toString() : "";

      // Score favors portrait/square headshots (0.7 to 1.1) and clear resolution
      const aspectPenalty = Math.abs(aspect - 0.85);
      const resolutionBonus = Math.min(width * height, 800 * 800) / 10000;
      const score = resolutionBonus - aspectPenalty * 30;

      if (filterStr.includes("DCTDecode")) {
        const rawBytes = Buffer.from(obj.contents);
        if (rawBytes.length > 1500) {
          candidates.push({ data: rawBytes, mimeType: "image/jpeg", score });
        }
      } else if (filterStr.includes("FlateDecode")) {
        const bpcObj = dict.get(PDFName.of("BitsPerComponent"));
        const bpc = bpcObj instanceof PDFNumber ? bpcObj.asNumber() : 8;
        const csObj = dict.get(PDFName.of("ColorSpace"));
        const csStr = csObj ? csObj.toString() : "";

        if (bpc === 8 && csStr.includes("DeviceRGB")) {
          try {
            const inflated = zlib.inflateSync(Buffer.from(obj.contents));
            const png = encodeRawRgbToPng(inflated, width, height, 3);
            if (png && png.length > 1500) {
              candidates.push({ data: png, mimeType: "image/png", score: score - 2 });
            }
          } catch {
            // Skip malformed or predicted streams safely
          }
        }
      }
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    return await savePhotoBuffer(best.data, best.mimeType);
  } catch {
    return null;
  }
}

async function extractPhotoFromDocx(buffer: Buffer): Promise<{ url: string; mimeType: string } | null> {
  try {
    const zip = await JSZip.loadAsync(buffer);
    const mediaEntries = Object.values(zip.files).filter(
      (f) => !f.dir && /^word\/media\/.+\.(jpe?g|png|webp)$/i.test(f.name)
    );
    if (mediaEntries.length === 0) return null;

    let bestBuffer: Buffer | null = null;
    let bestMime = "image/jpeg";

    for (const entry of mediaEntries) {
      const data = await entry.async("nodebuffer");
      if (data.length < 2500) continue; // Ignore tiny bullet/logo icons
      if (!bestBuffer || data.length > bestBuffer.length) {
        bestBuffer = data;
        const lower = entry.name.toLowerCase();
        if (lower.endsWith(".png")) bestMime = "image/png";
        else if (lower.endsWith(".webp")) bestMime = "image/webp";
        else bestMime = "image/jpeg";
      }
    }

    if (!bestBuffer) return null;
    return await savePhotoBuffer(bestBuffer, bestMime);
  } catch {
    return null;
  }
}

export async function parseCvFile(buffer: Buffer, fileName: string): Promise<ExtractedDocument> {
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".pdf")) {
    const { text } = await extractText(new Uint8Array(buffer), { mergePages: true });
    const photo = await extractPhotoFromPdf(buffer);
    return {
      text: (text || "").trim(),
      photoUrl: photo?.url ?? null,
      photoMimeType: photo?.mimeType ?? null,
    };
  }

  if (lower.endsWith(".docx")) {
    const result = await mammoth.extractRawText({ buffer });
    const photo = await extractPhotoFromDocx(buffer);
    return {
      text: (result.value || "").trim(),
      photoUrl: photo?.url ?? null,
      photoMimeType: photo?.mimeType ?? null,
    };
  }

  if (lower.endsWith(".txt") || lower.endsWith(".md")) {
    return {
      text: buffer.toString("utf-8").trim(),
      photoUrl: null,
      photoMimeType: null,
    };
  }

  throw new Error("Formato no soportado. Sube archivos PDF, DOCX o TXT.");
}
