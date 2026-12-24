import fs from "node:fs/promises";
import path from "node:path";
import {
  PDFDocument,
  StandardFonts,
  rgb,
  pushGraphicsState,
  popGraphicsState,
  moveTo,
  lineTo,
  appendBezierCurve,
  closePath,
  clip,
  endPath,
  setLineWidth,
  setStrokingColor,
  stroke,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import {
  DEFAULT_PHOTO_LAYOUT,
  normalizePhotoLayout,
  type PhotoLayout,
  type TailoredCV,
} from "@/types/tailored-cv";
import { parseBoldSegments } from "@/lib/ats/richText";

const PAGE_W = 612; // 8.5 in * 72 pt/in
const PAGE_H = 792; // 11 in * 72 pt/in
const PT_PER_PX = 0.75; // 612 / 816 === 792 / 1056

function sanitizeWinAnsi(input: string): string {
  return (input || "")
    .replace(/\*\*/g, "")
    .replace(/\u2013/g, "-")
    .replace(/\u2014/g, "-")
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    // Keep printable ASCII + Latin-1 Supplement (Spanish accents, ñ, ¿, ¡)
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
    .trim();
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const clean = sanitizeWinAnsi(text);
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      // If a single word is wider than maxWidth, force-break it safely
      if (font.widthOfTextAtSize(word, size) > maxWidth) {
        let chunk = "";
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, size) <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

interface RichWord {
  word: string;
  bold: boolean;
}

function wrapRichText(
  text: string,
  regFont: PDFFont,
  boldFont: PDFFont,
  size: number,
  maxWidth: number
): RichWord[][] {
  const segments = parseBoldSegments(text);
  const tokens: RichWord[] = [];

  for (const seg of segments) {
    const clean = sanitizeWinAnsi(seg.text);
    if (!clean) continue;
    for (const word of clean.split(" ")) {
      if (word) tokens.push({ word, bold: seg.bold });
    }
  }

  if (tokens.length === 0) return [];

  const spaceW = regFont.widthOfTextAtSize(" ", size);
  const lines: RichWord[][] = [];
  let current: RichWord[] = [];
  let currentW = 0;

  for (const tok of tokens) {
    const font = tok.bold ? boldFont : regFont;
    const w = font.widthOfTextAtSize(tok.word, size);
    const needed = current.length > 0 ? spaceW + w : w;

    if (current.length > 0 && currentW + needed > maxWidth) {
      lines.push(current);
      current = [tok];
      currentW = w;
    } else {
      current.push(tok);
      currentW += needed;
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

function drawRichLine(
  page: PDFPage,
  words: RichWord[],
  startX: number,
  y: number,
  size: number,
  regFont: PDFFont,
  boldFont: PDFFont,
  color: ReturnType<typeof rgb>
) {
  const spaceW = regFont.widthOfTextAtSize(" ", size);
  let cursorX = startX;
  words.forEach((tok, idx) => {
    if (idx > 0) cursorX += spaceW;
    const font = tok.bold ? boldFont : regFont;
    page.drawText(tok.word, { x: cursorX, y, size, font, color });
    cursorX += font.widthOfTextAtSize(tok.word, size);
  });
}

// Wrap a "BoldLabel: regular text" paragraph cleanly across multiple lines
function wrapLabeledLine(
  boldPrefix: string,
  restText: string,
  boldFont: PDFFont,
  regFont: PDFFont,
  size: number,
  maxWidth: number
): Array<{ bold?: string; regular: string }> {
  const hasTrailingSpace = /\s$/.test(boldPrefix);
  const cleanBold = sanitizeWinAnsi(boldPrefix) + (hasTrailingSpace ? " " : "");
  const cleanRest = sanitizeWinAnsi(restText);
  const prefixWidth = boldFont.widthOfTextAtSize(cleanBold, size);

  const words = cleanRest ? cleanRest.split(" ") : [];
  const result: Array<{ bold?: string; regular: string }> = [];

  // First line shares width with boldPrefix
  let firstLine = "";
  let idx = 0;
  const firstMax = Math.max(40, maxWidth - prefixWidth);
  while (idx < words.length) {
    const cand = firstLine ? `${firstLine} ${words[idx]}` : words[idx];
    if (regFont.widthOfTextAtSize(cand, size) <= firstMax) {
      firstLine = cand;
      idx++;
    } else {
      break;
    }
  }
  result.push({ bold: cleanBold, regular: firstLine });

  // Remaining lines use full maxWidth
  const remaining = words.slice(idx).join(" ");
  if (remaining) {
    const wrapped = wrapText(remaining, regFont, size, maxWidth);
    for (const line of wrapped) {
      result.push({ regular: line });
    }
  }
  return result;
}

interface DrawParams {
  page: PDFPage | null; // null = dry-run measurement pass
  cv: TailoredCV;
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  scale: number;
  compact: boolean;
  headerPhotoBox: { width: number; height: number } | null;
}

interface LayoutMetrics {
  endY: number;
  headerPhotoRect: { x: number; y: number; width: number; height: number } | null;
}

function renderCvLayout({
  page,
  cv,
  regular,
  bold,
  italic,
  scale,
  compact,
  headerPhotoBox,
}: DrawParams): LayoutMetrics {
  const marginX = compact ? 27 : 33;
  const marginTop = compact ? 21 : 24;
  const contentW = PAGE_W - marginX * 2;
  const black = rgb(0, 0, 0);

  const nameSize = (compact ? 15 : 16.5) * scale;
  const contactSize = (compact ? 8.5 : 9) * scale;
  const sectionSize = (compact ? 9.5 : 10.5) * scale;
  const roleSize = (compact ? 9.4 : 10.2) * scale;
  const dateSize = (compact ? 8.5 : 9.2) * scale;
  const bodySize = (compact ? 9.2 : 10) * scale;
  const lineHeight = bodySize * (compact ? 1.22 : 1.28);
  const sectionGap = (compact ? 6.5 : 9) * scale;
  const itemGap = (compact ? 4 : 5.5) * scale;
  const bulletGap = (compact ? 1.4 : 2) * scale;
  const bulletIndent = 10;

  let y = PAGE_H - marginTop;
  const headerTopY = y;

  const isEn = cv.language === "en";
  const labels = {
    summary: isEn ? "PROFESSIONAL SUMMARY" : "PERFIL PROFESIONAL",
    experience: isEn ? "WORK EXPERIENCE" : "EXPERIENCIA LABORAL",
    projects: isEn ? "FEATURED PROJECTS" : "PROYECTOS DESTACADOS",
    education: isEn ? "EDUCATION" : "EDUCACIÓN",
    skills: isEn ? "TECHNICAL SKILLS" : "HABILIDADES TÉCNICAS",
    certifications: isEn ? "CERTIFICATIONS" : "CERTIFICACIONES",
    languages: isEn ? "LANGUAGES" : "IDIOMAS",
    certAndLang: isEn ? "CERTIFICATIONS & LANGUAGES" : "CERTIFICACIONES E IDIOMAS",
  };

  // --- HEADER (Integrated photo sits flush-right cleanly ABOVE divider line) ---
  const headerTextW = headerPhotoBox ? contentW - headerPhotoBox.width - 12 : contentW;
  const fullName = sanitizeWinAnsi(cv.header.fullName).toUpperCase();
  const headlineSize = (compact ? 9 : 9.8) * scale;
  const nameLines = wrapText(fullName, bold, nameSize, headerTextW);
  const headlineLines = cv.header.targetHeadline
    ? wrapText(cv.header.targetHeadline, bold, headlineSize, headerTextW)
    : [];
  const contactLines = wrapText(cv.header.contactLine, regular, contactSize, headerTextW);

  const textBlockH =
    nameLines.length * nameSize * 1.15 +
    (headlineLines.length > 0 ? 2 * scale + headlineLines.length * headlineSize * 1.2 : 0) +
    3 * scale +
    contactLines.length * contactSize * 1.2;

  const photoH = headerPhotoBox ? headerPhotoBox.height : 0;
  const headerContentH = Math.max(textBlockH, photoH);
  const headerBottomY = headerTopY - headerContentH;

  // Align text cleanly to the bottom of the header row (matching flex items-end on screen!)
  let textCursorY = headerBottomY + textBlockH;
  for (const nLine of nameLines) {
    textCursorY -= nameSize * 1.1;
    if (page) {
      page.drawText(nLine, { x: marginX, y: textCursorY, size: nameSize, font: bold, color: black });
    }
  }

  if (headlineLines.length > 0) {
    textCursorY -= 2 * scale;
    const darkInk = rgb(0.12, 0.12, 0.14);
    for (const hLine of headlineLines) {
      textCursorY -= headlineSize * 1.18;
      if (page) {
        page.drawText(hLine, {
          x: marginX,
          y: textCursorY,
          size: headlineSize,
          font: bold,
          color: darkInk,
        });
      }
    }
  }

  textCursorY -= 3 * scale;
  for (const line of contactLines) {
    textCursorY -= contactSize * 1.2;
    if (page) {
      page.drawText(line, {
        x: marginX,
        y: textCursorY,
        size: contactSize,
        font: regular,
        color: black,
      });
    }
  }

  const headerPhotoRect = headerPhotoBox
    ? {
        x: marginX + contentW - headerPhotoBox.width,
        y: headerBottomY,
        width: headerPhotoBox.width,
        height: headerPhotoBox.height,
      }
    : null;

  y = headerBottomY - 5 * scale;
  if (page) {
    page.drawLine({
      start: { x: marginX, y },
      end: { x: marginX + contentW, y },
      thickness: 1.1,
      color: black,
    });
  }

  const drawSectionHeader = (title: string) => {
    y -= sectionGap;
    y -= sectionSize;
    if (page) {
      page.drawText(sanitizeWinAnsi(title), {
        x: marginX,
        y,
        size: sectionSize,
        font: bold,
        color: black,
      });
    }
    y -= 2.5 * scale;
    if (page) {
      page.drawLine({
        start: { x: marginX, y },
        end: { x: marginX + contentW, y },
        thickness: 0.75,
        color: black,
      });
    }
    y -= 2.5 * scale;
  };

  // --- SUMMARY (PERFIL PROFESIONAL) ---
  const summaryLines = wrapText(cv.summary, regular, bodySize, contentW);
  if (summaryLines.length > 0) {
    drawSectionHeader(labels.summary);
    for (const line of summaryLines) {
      y -= lineHeight;
      if (page) {
        page.drawText(line, { x: marginX, y, size: bodySize, font: regular, color: black });
      }
    }
  }

  // --- EXPERIENCE ---
  if (cv.experiences.length > 0) {
    drawSectionHeader(labels.experience);

    cv.experiences.forEach((exp, idx) => {
      if (idx > 0) y -= itemGap;

      const titleText = sanitizeWinAnsi(`${exp.company} - ${exp.role}`);
      const dateText = sanitizeWinAnsi(exp.dateRange || "");
      const dateWidth = dateText ? italic.widthOfTextAtSize(dateText, dateSize) : 0;
      const titleMaxW = dateText ? contentW - dateWidth - 10 : contentW;
      const titleLines = wrapText(titleText, bold, roleSize, titleMaxW);

      titleLines.forEach((tLine, tIdx) => {
        y -= roleSize * 1.18;
        if (page) {
          page.drawText(tLine, { x: marginX, y, size: roleSize, font: bold, color: black });
          if (tIdx === 0 && dateText) {
            page.drawText(dateText, {
              x: marginX + contentW - dateWidth,
              y,
              size: dateSize,
              font: italic,
              color: black,
            });
          }
        }
      });

      y -= 1.5 * scale;
      for (const bullet of exp.bullets) {
        const bLines = wrapRichText(bullet, regular, bold, bodySize, contentW - bulletIndent);
        bLines.forEach((bWords, bIdx) => {
          y -= lineHeight;
          if (page) {
            if (bIdx === 0) {
              page.drawText("•", {
                x: marginX + 2,
                y,
                size: bodySize,
                font: bold,
                color: black,
              });
            }
            drawRichLine(page, bWords, marginX + bulletIndent, y, bodySize, regular, bold, black);
          }
        });
        y -= bulletGap;
      }
    });
  }

  // --- PROJECTS ---
  if (cv.projects.length > 0) {
    drawSectionHeader(labels.projects);

    cv.projects.forEach((proj, idx) => {
      if (idx > 0) y -= itemGap;

      const titleText = sanitizeWinAnsi(
        proj.context ? `${proj.name} - ${proj.context}` : proj.name
      );
      const dateText = sanitizeWinAnsi(proj.dateRange || "");
      const dateWidth = dateText ? italic.widthOfTextAtSize(dateText, dateSize) : 0;
      const titleMaxW = dateText ? contentW - dateWidth - 10 : contentW;
      const titleLines = wrapText(titleText, bold, roleSize, titleMaxW);

      titleLines.forEach((tLine, tIdx) => {
        y -= roleSize * 1.18;
        if (page) {
          page.drawText(tLine, { x: marginX, y, size: roleSize, font: bold, color: black });
          if (tIdx === 0 && dateText) {
            page.drawText(dateText, {
              x: marginX + contentW - dateWidth,
              y,
              size: dateSize,
              font: italic,
              color: black,
            });
          }
        }
      });

      y -= 1.5 * scale;
      for (const bullet of proj.bullets) {
        const bLines = wrapRichText(bullet, regular, bold, bodySize, contentW - bulletIndent);
        bLines.forEach((bWords, bIdx) => {
          y -= lineHeight;
          if (page) {
            if (bIdx === 0) {
              page.drawText("•", {
                x: marginX + 2,
                y,
                size: bodySize,
                font: bold,
                color: black,
              });
            }
            drawRichLine(page, bWords, marginX + bulletIndent, y, bodySize, regular, bold, black);
          }
        });
        y -= bulletGap;
      }
    });
  }

  // --- EDUCATION ---
  if (cv.education.length > 0) {
    drawSectionHeader(labels.education);

    cv.education.forEach((edu, idx) => {
      if (idx > 0) y -= 2.5 * scale;
      const dateText = sanitizeWinAnsi(edu.dateRange || "");
      const dateWidth = dateText ? italic.widthOfTextAtSize(dateText, dateSize) : 0;
      const leftMaxW = dateText ? contentW - dateWidth - 10 : contentW;

      const rest = [edu.institution, edu.details].filter(Boolean).join(" | ");
      const lines = wrapLabeledLine(`${edu.degree} - `, rest, bold, regular, bodySize, leftMaxW);

      lines.forEach((l, lIdx) => {
        y -= lineHeight;
        if (page) {
          let cursorX = marginX;
          if (l.bold) {
            page.drawText(l.bold, { x: cursorX, y, size: bodySize, font: bold, color: black });
            cursorX += bold.widthOfTextAtSize(l.bold, bodySize);
          }
          if (l.regular) {
            page.drawText(l.regular, { x: cursorX, y, size: bodySize, font: regular, color: black });
          }
          if (lIdx === 0 && dateText) {
            page.drawText(dateText, {
              x: marginX + contentW - dateWidth,
              y,
              size: dateSize,
              font: italic,
              color: black,
            });
          }
        }
      });
    });
  }

  // --- SKILLS ---
  if (cv.skills.length > 0) {
    drawSectionHeader(labels.skills);

    cv.skills.forEach((skill, idx) => {
      if (idx > 0) y -= 1.5 * scale;
      const lines = wrapLabeledLine(
        `${skill.category}: `,
        skill.items,
        bold,
        regular,
        bodySize,
        contentW
      );
      for (const l of lines) {
        y -= lineHeight;
        if (page) {
          let cursorX = marginX;
          if (l.bold) {
            page.drawText(l.bold, { x: cursorX, y, size: bodySize, font: bold, color: black });
            cursorX += bold.widthOfTextAtSize(l.bold, bodySize);
          }
          if (l.regular) {
            page.drawText(l.regular, { x: cursorX, y, size: bodySize, font: regular, color: black });
          }
        }
      }
    });
  }

  // --- CERTIFICATIONS & LANGUAGES ---
  if (cv.certifications.length > 0 || cv.languages.length > 0) {
    const title =
      cv.certifications.length > 0 && cv.languages.length > 0
        ? labels.certAndLang
        : cv.certifications.length > 0
          ? labels.certifications
          : labels.languages;
    drawSectionHeader(title);

    if (cv.certifications.length > 0) {
      const lines = wrapLabeledLine(
        isEn ? "Certifications: " : "Certificaciones: ",
        cv.certifications.join(" | "),
        bold,
        regular,
        bodySize,
        contentW
      );
      for (const l of lines) {
        y -= lineHeight;
        if (page) {
          let cursorX = marginX;
          if (l.bold) {
            page.drawText(l.bold, { x: cursorX, y, size: bodySize, font: bold, color: black });
            cursorX += bold.widthOfTextAtSize(l.bold, bodySize);
          }
          if (l.regular) {
            page.drawText(l.regular, { x: cursorX, y, size: bodySize, font: regular, color: black });
          }
        }
      }
    }

    if (cv.languages.length > 0) {
      y -= 1.5 * scale;
      const lines = wrapLabeledLine(
        isEn ? "Languages: " : "Idiomas: ",
        cv.languages.join(" | "),
        bold,
        regular,
        bodySize,
        contentW
      );
      for (const l of lines) {
        y -= lineHeight;
        if (page) {
          let cursorX = marginX;
          if (l.bold) {
            page.drawText(l.bold, { x: cursorX, y, size: bodySize, font: bold, color: black });
            cursorX += bold.widthOfTextAtSize(l.bold, bodySize);
          }
          if (l.regular) {
            page.drawText(l.regular, { x: cursorX, y, size: bodySize, font: regular, color: black });
          }
        }
      }
    }
  }

  // Return bottom Y coordinate + integrated header photo target box
  return { endY: y, headerPhotoRect };
}

function buildClipPathOps(
  x: number,
  y: number,
  w: number,
  h: number,
  shape: PhotoLayout["shape"]
) {
  if (shape === "circle") {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = w / 2;
    const ry = h / 2;
    const k = 0.5522847498;
    return [
      moveTo(cx, cy + ry),
      appendBezierCurve(cx + rx * k, cy + ry, cx + rx, cy + ry * k, cx + rx, cy),
      appendBezierCurve(cx + rx, cy - ry * k, cx + rx * k, cy - ry, cx, cy - ry),
      appendBezierCurve(cx - rx * k, cy - ry, cx - rx, cy - ry * k, cx - rx, cy),
      appendBezierCurve(cx - rx, cy + ry * k, cx - rx * k, cy + ry, cx, cy + ry),
      closePath(),
    ];
  }

  if (shape === "rounded") {
    const r = Math.min(5, w * 0.12, h * 0.12);
    const k = r * 0.5522847498;
    return [
      moveTo(x + r, y),
      lineTo(x + w - r, y),
      appendBezierCurve(x + w - r + k, y, x + w, y + r - k, x + w, y + r),
      lineTo(x + w, y + h - r),
      appendBezierCurve(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h),
      lineTo(x + r, y + h),
      appendBezierCurve(x + r - k, y + h, x, y + h - r + k, x, y + h - r),
      lineTo(x, y + r),
      appendBezierCurve(x, y + r - k, x + r - k, y, x + r, y),
      closePath(),
    ];
  }

  return [
    moveTo(x, y),
    lineTo(x + w, y),
    lineTo(x + w, y + h),
    lineTo(x, y + h),
    closePath(),
  ];
}

async function drawPhotoInRect(
  pdfDoc: PDFDocument,
  page: PDFPage,
  photoUrl: string,
  rect: { x: number; y: number; width: number; height: number },
  layout: PhotoLayout
) {
  // Resolve local file safely inside public/uploads
  const cleanRel = photoUrl.replace(/^\/+/, "");
  const fullPath = path.resolve(process.cwd(), "public", cleanRel);
  const uploadsRoot = path.resolve(process.cwd(), "public", "uploads");
  if (!fullPath.startsWith(uploadsRoot)) return;

  let bytes: Buffer;
  try {
    bytes = await fs.readFile(fullPath);
  } catch {
    return;
  }

  let embedded;
  const lower = fullPath.toLowerCase();
  try {
    if (lower.endsWith(".png")) {
      embedded = await pdfDoc.embedPng(bytes);
    } else {
      embedded = await pdfDoc.embedJpg(bytes);
    }
  } catch {
    try {
      embedded = await pdfDoc.embedPng(bytes);
    } catch {
      try {
        embedded = await pdfDoc.embedJpg(bytes);
      } catch {
        return;
      }
    }
  }

  const { x: boxX, y: boxY, width: boxW, height: boxH } = rect;

  // CSS object-fit: cover + object-position: center ${objectPosY}%
  const imgRatio = embedded.width / embedded.height;
  const boxRatio = boxW / boxH;

  let drawW = boxW;
  let drawH = boxH;
  if (imgRatio > boxRatio) {
    drawH = boxH;
    drawW = boxH * imgRatio;
  } else {
    drawW = boxW;
    drawH = boxW / imgRatio;
  }

  const drawX = boxX - (drawW - boxW) / 2;
  const t = Math.max(0, Math.min(100, layout.objectPosY)) / 100;
  const drawY = boxY + (1 - t) * (boxH - drawH);

  const pathOps = buildClipPathOps(boxX, boxY, boxW, boxH, layout.shape);

  page.pushOperators(pushGraphicsState(), ...pathOps, clip(), endPath());
  page.drawImage(embedded, {
    x: drawX,
    y: drawY,
    width: drawW,
    height: drawH,
  });
  page.pushOperators(popGraphicsState());

  if (layout.border) {
    page.pushOperators(
      pushGraphicsState(),
      setLineWidth(0.6),
      setStrokingColor(rgb(0.82, 0.82, 0.84)),
      ...pathOps,
      stroke(),
      popGraphicsState()
    );
  }
}

export async function generateAtsPdfBytes(params: {
  cv: TailoredCV;
  photoUrl: string | null;
  includePhoto: boolean;
  photoLayout?: PhotoLayout | null;
  layoutDensity: "standard" | "compact";
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${params.cv.header.fullName || "CV"} - ATS`);
  pdfDoc.setCreator("CV Tailor");

  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const italic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  const compact = params.layoutDensity === "compact";
  const marginBottom = compact ? 22 : 26;
  const layout = normalizePhotoLayout(params.photoLayout || DEFAULT_PHOTO_LAYOUT);

  const headerPhotoBox =
    params.includePhoto && params.photoUrl && layout.placement === "header"
      ? { width: layout.width * PT_PER_PX, height: layout.height * PT_PER_PX }
      : null;

  // Auto-fit starting at crisp 10pt body size, scaling gently only when needed for 1-page fit
  const candidateScales = [1.0, 0.96, 0.92, 0.88, 0.84, 0.8, 0.76, 0.72, 0.68];
  let chosenScale = candidateScales[candidateScales.length - 1];
  for (const s of candidateScales) {
    const { endY } = renderCvLayout({
      page: null,
      cv: params.cv,
      regular,
      bold,
      italic,
      scale: s,
      compact,
      headerPhotoBox,
    });
    if (endY >= marginBottom) {
      chosenScale = s;
      break;
    }
  }

  const page = pdfDoc.addPage([PAGE_W, PAGE_H]);

  const { headerPhotoRect } = renderCvLayout({
    page,
    cv: params.cv,
    regular,
    bold,
    italic,
    scale: chosenScale,
    compact,
    headerPhotoBox,
  });

  if (params.includePhoto && params.photoUrl) {
    if (layout.placement === "header" && headerPhotoRect) {
      await drawPhotoInRect(pdfDoc, page, params.photoUrl, headerPhotoRect, layout);
    } else if (layout.placement === "free") {
      const freeRect = {
        x: layout.x * PT_PER_PX,
        y: PAGE_H - (layout.y + layout.height) * PT_PER_PX,
        width: layout.width * PT_PER_PX,
        height: layout.height * PT_PER_PX,
      };
      await drawPhotoInRect(pdfDoc, page, params.photoUrl, freeRect, layout);
    }
  }

  return await pdfDoc.save();
}
