import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { buildVerifiedStudyLinks } from "@/lib/study/verifiedResources";
import type { InterviewPrepKit } from "@/types/vacancy";

const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN_X = 42;
const MARGIN_TOP = 42;
const MARGIN_BOTTOM = 44;
const CONTENT_W = PAGE_W - MARGIN_X * 2;

const STAGE_LABELS: Record<string, string> = {
  pre_entrevista: "Pre-entrevista (RRHH)",
  primera_entrevista: "Primera Entrevista (Hiring Manager)",
  tecnica: "Entrevista Técnica",
  ingles: "Entrevista en Inglés",
};

function cleanWinAnsi(str: string): string {
  return (str || "")
    .replace(/\*\*/g, "")
    .replace(/\u2013|\u2014/g, "-")
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u00A0/g, " ")
    .replace(/\r/g, "")
    .replace(/[^\x0A\x20-\x7E\xA0-\xFF]/g, "")
    .trim();
}

function wrapLines(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const cleaned = cleanWinAnsi(text);
  if (!cleaned) return [];
  const paragraphs = cleaned.split("\n");
  const allLines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let cur = "";
    for (const w of words) {
      const cand = cur ? `${cur} ${w}` : w;
      if (font.widthOfTextAtSize(cand, size) <= maxWidth) {
        cur = cand;
      } else {
        if (cur) allLines.push(cur);
        if (font.widthOfTextAtSize(w, size) > maxWidth) {
          let chunk = "";
          for (const ch of w) {
            if (font.widthOfTextAtSize(chunk + ch, size) <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) allLines.push(chunk);
              chunk = ch;
            }
          }
          cur = chunk;
        } else {
          cur = w;
        }
      }
    }
    if (cur) allLines.push(cur);
  }
  return allLines;
}

class StudyPdfWriter {
  private doc: PDFDocument;
  private page!: PDFPage;
  private pages: PDFPage[] = [];
  private y = PAGE_H - MARGIN_TOP;
  private regular: PDFFont;
  private bold: PDFFont;
  private italic: PDFFont;

  constructor(doc: PDFDocument, regular: PDFFont, bold: PDFFont, italic: PDFFont) {
    this.doc = doc;
    this.regular = regular;
    this.bold = bold;
    this.italic = italic;
    this.newPage();
  }

  private newPage() {
    this.page = this.doc.addPage([PAGE_W, PAGE_H]);
    this.pages.push(this.page);
    this.y = PAGE_H - MARGIN_TOP;
  }

  private ensureSpace(needed: number) {
    if (this.y - needed < MARGIN_BOTTOM) {
      this.newPage();
    }
  }

  space(pts: number) {
    this.y -= pts;
  }

  drawBanner(
    company: string,
    roleTitle: string,
    stage: string,
    language: string,
    eyebrow = "GUÍA DE ESTUDIO Y PREPARACIÓN DE ENTREVISTA",
    extraMeta?: string
  ) {
    const black = rgb(0.05, 0.05, 0.07);
    const muted = rgb(0.35, 0.35, 0.4);

    this.page.drawText(cleanWinAnsi(eyebrow), {
      x: MARGIN_X,
      y: this.y - 10,
      size: 8.5,
      font: this.bold,
      color: muted,
    });
    this.y -= 16;

    const titleLines = wrapLines(`${company} - ${roleTitle}`, this.bold, 16, CONTENT_W);
    for (const line of titleLines) {
      this.y -= 19;
      this.page.drawText(line, { x: MARGIN_X, y: this.y, size: 16, font: this.bold, color: black });
    }

    const baseMeta = `Etapa: ${STAGE_LABELS[stage] || stage}  |  Idioma: ${language.toUpperCase()}  |  Generada: ${new Date().toISOString().slice(0, 10)}`;
    const meta = extraMeta ? `${baseMeta}  |  ${extraMeta}` : baseMeta;
    this.y -= 15;
    this.page.drawText(cleanWinAnsi(meta), {
      x: MARGIN_X,
      y: this.y,
      size: 8.8,
      font: this.italic,
      color: muted,
    });

    this.y -= 10;
    this.page.drawLine({
      start: { x: MARGIN_X, y: this.y },
      end: { x: MARGIN_X + CONTENT_W, y: this.y },
      thickness: 1.5,
      color: black,
    });
    this.y -= 14;
  }

  drawCalloutBox(
    heading: string,
    body: string,
    tone: "slate" | "indigo" = "slate",
    indent = 6
  ) {
    const boxW = CONTENT_W - indent;
    const padX = 9;
    const padY = 7;
    const headSize = 8.4;
    const bodySize = 9.2;
    const bodyLh = bodySize * 1.35;
    const innerW = boxW - padX * 2;

    const bodyLines = wrapLines(body, this.regular, bodySize, innerW);
    const totalH = padY * 2 + 12 + bodyLines.length * bodyLh + 2;

    // If single box fits on a page, keep it together; otherwise stream cleanly across pages
    if (totalH <= PAGE_H - MARGIN_TOP - MARGIN_BOTTOM - 20) {
      this.ensureSpace(totalH + 6);
      const topY = this.y;
      const bottomY = topY - totalH;
      const fill = tone === "indigo" ? rgb(0.95, 0.96, 0.99) : rgb(0.96, 0.96, 0.97);
      const border = tone === "indigo" ? rgb(0.32, 0.36, 0.62) : rgb(0.76, 0.76, 0.8);
      const headColor = tone === "indigo" ? rgb(0.18, 0.22, 0.48) : rgb(0.22, 0.22, 0.26);

      this.page.drawRectangle({
        x: MARGIN_X + indent,
        y: bottomY,
        width: boxW,
        height: totalH,
        color: fill,
        borderColor: border,
        borderWidth: 0.7,
      });

      // Left accent strip
      this.page.drawRectangle({
        x: MARGIN_X + indent,
        y: bottomY,
        width: 2.5,
        height: totalH,
        color: border,
      });

      let curY = topY - padY - 8;
      this.page.drawText(cleanWinAnsi(heading.toUpperCase()), {
        x: MARGIN_X + indent + padX,
        y: curY,
        size: headSize,
        font: this.bold,
        color: headColor,
      });

      curY -= 4;
      for (const l of bodyLines) {
        curY -= bodyLh;
        this.page.drawText(l, {
          x: MARGIN_X + indent + padX,
          y: curY,
          size: bodySize,
          font: this.regular,
          color: rgb(0.08, 0.08, 0.1),
        });
      }

      this.y = bottomY - 6;
    } else {
      this.drawLabeled(heading, body, indent);
    }
  }

  drawFlashcardBlock(
    cardNumber: number,
    question: string,
    answer: string,
    topicTag?: string,
    cardPrefix = "FLASHCARD"
  ) {
    const padX = 9;
    const padY = 7;
    const qSize = 9.4;
    const aSize = 9.0;
    const qLh = qSize * 1.32;
    const aLh = aSize * 1.34;
    const innerW = CONTENT_W - padX * 2;

    const headerLabel = topicTag
      ? `${cardPrefix} #${cardNumber}  -  ${topicTag}`
      : `${cardPrefix} #${cardNumber}`;
    const qLines = wrapLines(`P: ${question}`, this.bold, qSize, innerW);
    const aLines = wrapLines(`R: ${answer}`, this.regular, aSize, innerW);
    const totalH = padY * 2 + 11 + qLines.length * qLh + 5 + aLines.length * aLh + 3;

    if (totalH <= PAGE_H - MARGIN_TOP - MARGIN_BOTTOM - 20) {
      this.ensureSpace(totalH + 6);
      const topY = this.y;
      const bottomY = topY - totalH;

      this.page.drawRectangle({
        x: MARGIN_X,
        y: bottomY,
        width: CONTENT_W,
        height: totalH,
        color: rgb(0.985, 0.985, 0.99),
        borderColor: rgb(0.78, 0.78, 0.82),
        borderWidth: 0.7,
      });

      let curY = topY - padY - 8;
      this.page.drawText(cleanWinAnsi(headerLabel), {
        x: MARGIN_X + padX,
        y: curY,
        size: 7.8,
        font: this.bold,
        color: rgb(0.32, 0.34, 0.45),
      });

      curY -= 3;
      for (const l of qLines) {
        curY -= qLh;
        this.page.drawText(l, {
          x: MARGIN_X + padX,
          y: curY,
          size: qSize,
          font: this.bold,
          color: rgb(0.05, 0.05, 0.08),
        });
      }

      curY -= 4;
      this.page.drawLine({
        start: { x: MARGIN_X + padX, y: curY },
        end: { x: MARGIN_X + CONTENT_W - padX, y: curY },
        thickness: 0.4,
        color: rgb(0.84, 0.84, 0.88),
      });
      curY -= 2;

      for (const l of aLines) {
        curY -= aLh;
        this.page.drawText(l, {
          x: MARGIN_X + padX,
          y: curY,
          size: aSize,
          font: this.regular,
          color: rgb(0.12, 0.12, 0.15),
        });
      }

      this.y = bottomY - 6;
    } else {
      this.drawLabeled(`Flashcard #${cardNumber} - Pregunta`, question, 4);
      this.drawLabeled("Respuesta modelo", answer, 8);
      this.space(4);
    }
  }

  drawDivider() {
    this.ensureSpace(10);
    this.y -= 4;
    this.page.drawLine({
      start: { x: MARGIN_X, y: this.y },
      end: { x: MARGIN_X + CONTENT_W, y: this.y },
      thickness: 0.5,
      color: rgb(0.84, 0.84, 0.88),
    });
    this.y -= 8;
  }

  drawSection(title: string) {
    this.ensureSpace(34);
    this.y -= 8;
    const black = rgb(0.05, 0.05, 0.07);
    this.y -= 12;
    this.page.drawText(cleanWinAnsi(title.toUpperCase()), {
      x: MARGIN_X,
      y: this.y,
      size: 11,
      font: this.bold,
      color: black,
    });
    this.y -= 4;
    this.page.drawLine({
      start: { x: MARGIN_X, y: this.y },
      end: { x: MARGIN_X + CONTENT_W, y: this.y },
      thickness: 0.75,
      color: black,
    });
    this.y -= 8;
  }

  drawSubheading(title: string, badge?: string) {
    this.ensureSpace(26);
    this.y -= 4;
    const black = rgb(0.06, 0.06, 0.08);
    const full = badge ? `${title} [${badge.toUpperCase()}]` : title;
    const lines = wrapLines(full, this.bold, 10, CONTENT_W);
    for (const l of lines) {
      this.ensureSpace(14);
      this.y -= 13;
      this.page.drawText(l, { x: MARGIN_X, y: this.y, size: 10, font: this.bold, color: black });
    }
    this.y -= 2;
  }

  drawParagraph(text: string, opts: { italic?: boolean; indent?: number; size?: number; muted?: boolean } = {}) {
    const size = opts.size ?? 9.5;
    const indent = opts.indent ?? 0;
    const font = opts.italic ? this.italic : this.regular;
    const color = opts.muted ? rgb(0.32, 0.32, 0.36) : rgb(0.1, 0.1, 0.12);
    const lines = wrapLines(text, font, size, CONTENT_W - indent);
    const lh = size * 1.35;
    for (const l of lines) {
      this.ensureSpace(lh + 2);
      this.y -= lh;
      this.page.drawText(l, { x: MARGIN_X + indent, y: this.y, size, font, color });
    }
    this.y -= 4;
  }

  drawLabeled(label: string, value: string, indent = 0) {
    const text = `${label}: ${value}`;
    const size = 9.3;
    const lh = size * 1.35;
    const lines = wrapLines(text, this.regular, size, CONTENT_W - indent);
    const black = rgb(0.08, 0.08, 0.1);
    lines.forEach((l, idx) => {
      this.ensureSpace(lh + 2);
      this.y -= lh;
      if (idx === 0) {
        const cleanLabel = cleanWinAnsi(`${label}: `);
        const labelW = this.bold.widthOfTextAtSize(cleanLabel, size);
        if (l.startsWith(cleanLabel.trim())) {
          const rest = l.slice(cleanLabel.trim().length).trimStart();
          this.page.drawText(cleanLabel, {
            x: MARGIN_X + indent,
            y: this.y,
            size,
            font: this.bold,
            color: black,
          });
          this.page.drawText(rest, {
            x: MARGIN_X + indent + labelW,
            y: this.y,
            size,
            font: this.regular,
            color: black,
          });
          return;
        }
      }
      this.page.drawText(l, {
        x: MARGIN_X + indent,
        y: this.y,
        size,
        font: this.regular,
        color: black,
      });
    });
    this.y -= 3;
  }

  drawBullet(text: string, indent = 10) {
    const size = 9.2;
    const lh = size * 1.32;
    const lines = wrapLines(text, this.regular, size, CONTENT_W - indent - 10);
    const black = rgb(0.1, 0.1, 0.12);
    lines.forEach((l, idx) => {
      this.ensureSpace(lh + 2);
      this.y -= lh;
      if (idx === 0) {
        this.page.drawText("•", {
          x: MARGIN_X + indent,
          y: this.y,
          size,
          font: this.bold,
          color: black,
        });
      }
      this.page.drawText(l, {
        x: MARGIN_X + indent + 9,
        y: this.y,
        size,
        font: this.regular,
        color: black,
      });
    });
    this.y -= 2;
  }

  drawFooters(company: string, label = "Guía de Entrevista") {
    const total = this.pages.length;
    const muted = rgb(0.45, 0.45, 0.5);
    this.pages.forEach((p, idx) => {
      const left = cleanWinAnsi(`CV Tailor - ${label} (${company})`);
      const right = `Página ${idx + 1} de ${total}`;
      const rightW = this.regular.widthOfTextAtSize(right, 8);
      p.drawLine({
        start: { x: MARGIN_X, y: 28 },
        end: { x: MARGIN_X + CONTENT_W, y: 28 },
        thickness: 0.4,
        color: rgb(0.82, 0.82, 0.85),
      });
      p.drawText(left, { x: MARGIN_X, y: 17, size: 8, font: this.regular, color: muted });
      p.drawText(right, {
        x: MARGIN_X + CONTENT_W - rightW,
        y: 17,
        size: 8,
        font: this.regular,
        color: muted,
      });
    });
  }
}

export async function generateStudyGuidePdfBytes(params: {
  company: string;
  roleTitle: string;
  prepKit: InterviewPrepKit;
}): Promise<Uint8Array> {
  const { company, roleTitle, prepKit } = params;
  const doc = await PDFDocument.create();
  doc.setTitle(`Guía de Estudio - ${company} - ${roleTitle}`);
  doc.setCreator("CV Tailor");

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.HelveticaOblique);

  const w = new StudyPdfWriter(doc, regular, bold, italic);

  // Header Banner
  w.drawBanner(company, roleTitle, prepKit.stage, prepKit.language);

  // 1. Pitch 60s
  w.drawSection("1. Pitch de 60 segundos (Cuéntame sobre ti)");
  w.drawParagraph(prepKit.pitch60s, { size: 9.8 });

  // 1.5 Metodología de Estudio (si existe)
  if (prepKit.studyMethodology && prepKit.studyMethodology.length > 0) {
    w.drawSection("Metodología de Estudio Recomendada");
    prepKit.studyMethodology.forEach((step) => {
      w.drawLabeled(
        `Paso ${step.stepNumber} - ${step.title} (${step.duration})`,
        step.action,
        4
      );
    });
  }

  // 2. Plan de Estudio Detallado
  w.drawSection("2. Temario de Estudio Específico (Cruce Vacante vs. Tu CV)");
  prepKit.studyTopics.forEach((topic, idx) => {
    w.drawSubheading(`${idx + 1}. ${topic.topic}`, `Prioridad ${topic.priority}`);
    if (topic.vacancyRequirement) {
      w.drawLabeled("Qué pide la vacante", topic.vacancyRequirement, 6);
    }
    if (topic.cvEvidence) {
      w.drawLabeled("Qué dice tu CV enviado", topic.cvEvidence, 6);
    }
    if (topic.studyFocus) {
      w.drawLabeled("Qué debes dominar exactamente", topic.studyFocus, 6);
    }
    w.drawLabeled("Por qué lo preguntan", topic.whyTheyAsk, 6);

    if (topic.keyConcepts.length > 0) {
      w.drawParagraph("Conceptos clave para dominar:", { italic: true, indent: 6, size: 8.8, muted: true });
      topic.keyConcepts.forEach((kc) => w.drawBullet(kc, 12));
    }

    if (topic.practicalExamples && topic.practicalExamples.length > 0) {
      w.drawParagraph("Ejemplos prácticos / comandos / escenarios:", {
        italic: true,
        indent: 6,
        size: 8.8,
        muted: true,
      });
      topic.practicalExamples.forEach((ex) => w.drawBullet(ex, 12));
    }

    if (topic.interviewTraps) {
      w.drawLabeled("Error común a evitar", topic.interviewTraps, 6);
    }

    // Verified official study links
    const links = buildVerifiedStudyLinks(topic.topic, topic.keyConcepts, prepKit.language);
    if (links.length > 0) {
      w.drawParagraph("Recursos verificados para repasar:", {
        italic: true,
        indent: 6,
        size: 8.8,
        muted: true,
      });
      links.forEach((lnk) => w.drawBullet(`${lnk.title}: ${lnk.url}`, 12));
    }

    // If user generated an on-demand deep-dive textbook module for this topic, include it in full!
    if (topic.deepDive) {
      w.space(3);
      w.drawLabeled("Explicación técnica a fondo", topic.deepDive.executiveExplanation, 6);
      if (topic.deepDive.stepByStepFramework.length > 0) {
        w.drawParagraph("Framework / Paso a paso operativo:", {
          italic: true,
          indent: 6,
          size: 8.8,
          muted: true,
        });
        topic.deepDive.stepByStepFramework.forEach((st, sIdx) =>
          w.drawBullet(`${sIdx + 1}. ${st}`, 12)
        );
      }
      w.drawLabeled("Caso práctico de entrevista", topic.deepDive.realCaseSimulation.scenario, 6);
      w.drawLabeled("Resolución experta", topic.deepDive.realCaseSimulation.expertResolution, 6);
      if (topic.deepDive.cvNarrative) {
        w.drawLabeled(
          `Cómo explicarlo desde tu CV (${topic.deepDive.cvNarrative.methodologyUsed})`,
          topic.deepDive.cvNarrative.situation,
          6
        );
        topic.deepDive.cvNarrative.stepByStepHowIDidIt.forEach((s, idx) =>
          w.drawBullet(`${idx + 1}. ${s}`, 12)
        );
        w.drawLabeled("Resultado y validación", topic.deepDive.cvNarrative.resultAndValidation, 6);
        w.drawLabeled("Guion hablado (1ª persona)", topic.deepDive.cvNarrative.spokenScript, 6);
      } else {
        w.drawLabeled("Cómo conectarlo con tu CV", topic.deepDive.howToConnectWithYourCv, 6);
      }

      if (topic.deepDive.quickFlashcards.length > 0) {
        w.drawParagraph("Preguntas relámpago de autoevaluación:", {
          italic: true,
          indent: 6,
          size: 8.8,
          muted: true,
        });
        topic.deepDive.quickFlashcards.forEach((fc) => {
          w.drawBullet(`P: ${fc.question} -> R: ${fc.answer}`, 12);
        });
      }
    }
    w.space(6);
  });

  // 3. Keywords Cheat Sheet
  if (prepKit.keywordsToUse.length > 0) {
    w.drawSection("3. Palabras Clave y Vocabulario del Puesto");
    prepKit.keywordsToUse.forEach((kw) => {
      w.drawLabeled(kw.keyword, kw.howToUse, 4);
    });
  }

  // 4. Experience Talking Points
  if (prepKit.experienceTalkingPoints.length > 0) {
    w.drawSection("4. Qué Decir de tu Experiencia (Alineado al CV Enviado)");
    prepKit.experienceTalkingPoints.forEach((exp) => {
      w.drawSubheading(`${exp.company} - ${exp.role}`);
      w.drawLabeled("Enfoque a destacar", exp.angleToHighlight, 6);
      w.drawLabeled("Historia STAR (45 seg)", exp.starStory, 6);
      w.drawLabeled("Posible repregunta difícil", exp.possibleFollowUp, 6);
      w.space(4);
    });
  }

  // 5. Likely Questions
  if (prepKit.likelyQuestions.length > 0) {
    w.drawSection("5. Preguntas Probables y Respuestas Modelo");
    prepKit.likelyQuestions.forEach((lq, idx) => {
      w.drawSubheading(`${idx + 1}. ${lq.question}`);
      w.drawLabeled("Qué evalúan", lq.whatTheyEvaluate, 6);
      w.drawLabeled("Respuesta sugerida", lq.suggestedAnswer, 6);
      w.space(4);
    });
  }

  // 6. Smart Questions to Ask
  if (prepKit.questionsToAsk.length > 0) {
    w.drawSection("6. Preguntas Inteligentes para Hacer al Final");
    prepKit.questionsToAsk.forEach((q, idx) => {
      w.drawBullet(`${idx + 1}. ${q}`, 6);
    });
  }

  w.drawFooters(company);
  return await doc.save();
}

export async function generateFlashcardsAndCasesPdfBytes(params: {
  company: string;
  roleTitle: string;
  prepKit: InterviewPrepKit;
  topicId?: string;
}): Promise<Uint8Array> {
  const { company, roleTitle, prepKit, topicId } = params;
  const targetTopics = topicId
    ? prepKit.studyTopics.filter((t) => t.id === topicId)
    : prepKit.studyTopics;

  const topics = targetTopics.length > 0 ? targetTopics : prepKit.studyTopics;
  const totalFlashcards = topics.reduce(
    (sum, t) => sum + (t.deepDive?.quickFlashcards?.length || 0),
    0
  );
  const deepCount = topics.filter((t) => Boolean(t.deepDive)).length;

  const doc = await PDFDocument.create();
  doc.setTitle(`Casos Simulados, Conexión CV y Flashcards - ${company} - ${roleTitle}`);
  doc.setCreator("CV Tailor");

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.HelveticaOblique);

  const w = new StudyPdfWriter(doc, regular, bold, italic);

  w.drawBanner(
    company,
    roleTitle,
    prepKit.stage,
    prepKit.language,
    "CUADERNILLO DE ENTREVISTA: CONEXIÓN CON TU CV, CASOS SIMULADOS Y FLASHCARDS",
    `Temas: ${topics.length} (${deepCount} profundizados)  |  Flashcards: ${totalFlashcards}`
  );

  // Parte 1: Conexión con tu CV Real + Caso Práctico Simulado por cada tema
  w.drawSection("1. Casos Prácticos Simulados y Conexión con tu CV Real");

  topics.forEach((topic, idx) => {
    const phaseLabel =
      topic.studyPhase === "brecha_critica"
        ? "Brecha crítica"
        : topic.studyPhase === "defensa_cv"
          ? "Defensa CV"
          : topic.studyPhase === "refuerzo_tecnico"
            ? "Refuerzo técnico"
            : `Prioridad ${topic.priority}`;

    w.drawSubheading(`${idx + 1}. ${topic.topic}`, phaseLabel);

    if (topic.deepDive) {
      // A) Caso práctico simulado
      w.drawCalloutBox(
        "Caso práctico simulado de entrevista - Escenario",
        topic.deepDive.realCaseSimulation.scenario,
        "slate",
        6
      );
      w.drawLabeled(
        "Resolución experta paso a paso",
        topic.deepDive.realCaseSimulation.expertResolution,
        6
      );

      // B) Cómo conectarlo con tu CV real
      if (topic.deepDive.cvNarrative) {
        const nar = topic.deepDive.cvNarrative;
        w.space(2);
        w.drawLabeled("Cómo conectarlo con tu CV real - Metodología", nar.methodologyUsed, 6);
        w.drawLabeled("1. Situación / Contexto", nar.situation, 6);
        if (nar.stepByStepHowIDidIt.length > 0) {
          w.drawParagraph("2. Cómo lo hice paso a paso:", {
            italic: true,
            indent: 6,
            size: 8.8,
            muted: true,
          });
          nar.stepByStepHowIDidIt.forEach((step, sIdx) => {
            w.drawBullet(`${sIdx + 1}. ${step}`, 12);
          });
        }
        w.drawLabeled("3. Validación y resultado", nar.resultAndValidation, 6);
        w.drawCalloutBox(
          "Guion claro en 1ª persona (listo para decir en entrevista)",
          nar.spokenScript,
          "indigo",
          6
        );
      } else {
        w.drawCalloutBox(
          "Cómo conectarlo con tu CV real",
          topic.deepDive.howToConnectWithYourCv,
          "indigo",
          6
        );
      }
    } else {
      w.drawParagraph(
        "Este tema aún no ha sido profundizado en la app. Usa 'Completar temas faltantes' para generar su caso simulado, explicación en 1ª persona y flashcards.",
        { italic: true, indent: 6, size: 8.8, muted: true }
      );
      if (topic.vacancyRequirement) {
        w.drawLabeled("Qué pide la vacante", topic.vacancyRequirement, 6);
      }
      if (topic.cvEvidence) {
        w.drawLabeled("Qué dice tu CV enviado", topic.cvEvidence, 6);
      }
      if (topic.studyFocus) {
        w.drawLabeled("Qué debes dominar", topic.studyFocus, 6);
      }
    }

    if (idx < topics.length - 1) {
      w.drawDivider();
    }
  });

  // Parte 2: Compendio completo de todas las Flashcards
  w.drawSection(
    `2. Compendio Completo de Flashcards de Autoevaluación (${totalFlashcards} tarjetas)`
  );

  if (totalFlashcards === 0) {
    w.drawParagraph(
      "Todavía no hay flashcards generadas para estos temas. Haz clic en 'Completar temas faltantes' o 'Profundizar tema + Flashcards' en CV Tailor para generarlas automáticamente.",
      { italic: true, size: 9.2, muted: true }
    );
  } else {
    let cardCounter = 1;
    topics.forEach((topic) => {
      const cards = topic.deepDive?.quickFlashcards || [];
      if (cards.length === 0) return;

      w.drawSubheading(topic.topic, `${cards.length} flashcards`);
      cards.forEach((fc) => {
        w.drawFlashcardBlock(cardCounter, fc.question, fc.answer, topic.topic);
        cardCounter += 1;
      });
      w.space(4);
    });
  }

  w.drawFooters(company, "Casos Simulados, CV y Flashcards");
  return await doc.save();
}

export async function generatePresentationGuidePdfBytes(params: {
  company: string;
  roleTitle: string;
  prepKit: InterviewPrepKit;
}): Promise<Uint8Array> {
  const { company, roleTitle, prepKit } = params;
  const guide = prepKit.presentationGuide;

  const doc = await PDFDocument.create();
  doc.setTitle(`Guía de Presentación y Guion - ${company} - ${roleTitle}`);
  doc.setCreator("CV Tailor");

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.HelveticaOblique);

  const w = new StudyPdfWriter(doc, regular, bold, italic);

  w.drawBanner(
    company,
    roleTitle,
    prepKit.stage,
    prepKit.language,
    "GUÍA DE PRESENTACIÓN Y GUION DE ENTREVISTA (LISTO PARA DECIR)",
    "Formato en 1ª persona para leer o ensayar en voz alta"
  );

  // 1. Cómo presentarte (Pitch 60s)
  w.drawSection("1. Cómo Presentarte (Saludo y Pitch de 60 segundos)");
  w.drawCalloutBox(
    "Guion de apertura listo para decir en voz alta",
    guide?.openingGreetingScript || prepKit.pitch60s,
    "indigo",
    0
  );

  // 2. Datos de la empresa y por qué quieres entrar ahí
  if (guide?.companyOverview) {
    w.drawSection(`2. Datos Clave de ${company} y Por Qué Quieres Entrar Ahí`);
    w.drawLabeled("Qué hace la empresa", guide.companyOverview.whatTheyDo, 4);
    w.drawLabeled("Misión de este puesto", guide.companyOverview.roleMission, 4);

    if (guide.companyOverview.keyFactsToMention.length > 0) {
      w.drawParagraph("Datos clave para mencionar y demostrar que investigaste:", {
        italic: true,
        indent: 4,
        size: 8.8,
        muted: true,
      });
      guide.companyOverview.keyFactsToMention.forEach((fact) => w.drawBullet(fact, 10));
    }

    w.space(2);
    w.drawCalloutBox(
      `Guion listo: "¿Por qué quieres trabajar en ${company}?"`,
      guide.companyOverview.whyThisCompanyScript,
      "indigo",
      4
    );
  }

  // 3. Información valiosa de ti (cartas fuertes + historias habladas)
  w.drawSection("3. Información Valiosa de Ti (Cartas Fuertes y Experiencias)");

  if (guide?.myValuableInfo) {
    if (guide.myValuableInfo.valuePropositionBullets.length > 0) {
      w.drawParagraph("Tus argumentos más fuertes listos para mencionar en entrevista:", {
        italic: true,
        indent: 4,
        size: 8.8,
        muted: true,
      });
      guide.myValuableInfo.valuePropositionBullets.forEach((item) => w.drawBullet(item, 10));
      w.space(4);
    }

    if (guide.myValuableInfo.spokenExperienceStories.length > 0) {
      w.drawParagraph("Guiones cortos de tu experiencia (en 1ª persona, listos para decir):", {
        italic: true,
        indent: 4,
        size: 8.8,
        muted: true,
      });
      guide.myValuableInfo.spokenExperienceStories.forEach((story) => {
        w.drawCalloutBox(`${story.company} - ${story.role}`, story.script, "slate", 4);
      });
    }
  } else if (prepKit.experienceTalkingPoints.length > 0) {
    prepKit.experienceTalkingPoints.forEach((exp) => {
      w.drawCalloutBox(`${exp.company} - ${exp.role}`, exp.starStory, "slate", 4);
    });
  }

  if (prepKit.keywordsToUse.length > 0) {
    w.space(2);
    w.drawParagraph("Palabras clave de alto valor que conviene integrar al hablar:", {
      italic: true,
      indent: 4,
      size: 8.8,
      muted: true,
    });
    const kwLine = prepKit.keywordsToUse.map((k) => k.keyword).join("  |  ");
    w.drawParagraph(kwLine, { indent: 8, size: 9.0 });
  }

  // 4. Preguntas que te pueden hacer sobre ti
  const personalQs =
    guide?.questionsAboutMe && guide.questionsAboutMe.length > 0
      ? guide.questionsAboutMe
      : prepKit.likelyQuestions.map((lq) => ({
          question: lq.question,
          spokenAnswer: lq.suggestedAnswer,
        }));

  if (personalQs.length > 0) {
    w.drawSection(
      `4. Preguntas que te Pueden Hacer Sobre Ti (${personalQs.length} respuestas listas)`
    );
    personalQs.forEach((item, idx) => {
      w.drawFlashcardBlock(
        idx + 1,
        item.question,
        item.spokenAnswer,
        "LISTO PARA DECIR",
        "PREGUNTA"
      );
    });
  }

  // 5. Preguntas para hacerle a la empresa y cierre fuerte
  const questionsToAsk =
    guide?.questionsToAskCompany && guide.questionsToAskCompany.length > 0
      ? guide.questionsToAskCompany
      : prepKit.questionsToAsk;

  if (questionsToAsk.length > 0 || guide?.myValuableInfo?.closingPitchScript) {
    w.drawSection(`5. Preguntas para Hacerle a ${company} y Cierre Fuerte`);
    questionsToAsk.forEach((q, idx) => {
      w.drawBullet(`${idx + 1}. ${q}`, 6);
    });
    if (guide?.myValuableInfo?.closingPitchScript) {
      w.space(4);
      w.drawCalloutBox(
        "Frase de cierre fuerte (1ª persona)",
        guide.myValuableInfo.closingPitchScript,
        "indigo",
        4
      );
    }
  }

  w.drawFooters(company, "Guía de Presentación y Guion");
  return await doc.save();
}
