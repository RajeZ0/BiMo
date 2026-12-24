import JSZip from "jszip";
import type { TailoredCV } from "@/types/tailored-cv";
import { parseBoldSegments } from "@/lib/ats/richText";

// US Letter = 8.5in x 11in = 12240 x 15840 twips; margins 0.45in = 648 twips => printable width = 10944 twips
const PRINTABLE_TWIPS = 10944;

function escapeXml(str: string): string {
  return (str || "")
    .replace(/\*\*/g, "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function runXml(
  text: string,
  opts: { bold?: boolean; italic?: boolean; sizeHalfPt?: number; color?: string } = {}
): string {
  const rPrParts: string[] = [
    `<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>`,
    `<w:color w:val="${opts.color || "000000"}"/>`,
    `<w:sz w:val="${opts.sizeHalfPt ?? 20}"/>`,
    `<w:szCs w:val="${opts.sizeHalfPt ?? 20}"/>`,
  ];
  if (opts.bold) rPrParts.push(`<w:b/>`);
  if (opts.italic) rPrParts.push(`<w:i/>`);
  return `<w:r><w:rPr>${rPrParts.join("")}</w:rPr><w:t xml:space="preserve">${escapeXml(
    text
  )}</w:t></w:r>`;
}

function sectionHeaderXml(title: string): string {
  return `<w:p>
    <w:pPr>
      <w:spacing w:before="140" w:after="60" w:line="240" w:lineRule="auto"/>
      <w:keepNext/>
      <w:pBdr>
        <w:bottom w:val="single" w:sz="6" w:space="2" w:color="000000"/>
      </w:pBdr>
    </w:pPr>
    ${runXml(title.toUpperCase(), { bold: true, sizeHalfPt: 21 })}
  </w:p>`;
}

function roleRowXml(leftBold: string, leftNormal: string | null, rightItalic: string): string {
  const runs: string[] = [runXml(leftBold, { bold: true, sizeHalfPt: 20 })];
  if (leftNormal) {
    runs.push(runXml(leftNormal, { sizeHalfPt: 20 }));
  }
  if (rightItalic) {
    runs.push(`<w:r><w:tab/></w:r>`);
    runs.push(runXml(rightItalic, { italic: true, sizeHalfPt: 19 }));
  }

  return `<w:p>
    <w:pPr>
      <w:spacing w:before="90" w:after="30" w:line="240" w:lineRule="auto"/>
      <w:keepNext/>
      <w:tabs>
        <w:tab w:val="right" w:pos="${PRINTABLE_TWIPS}"/>
      </w:tabs>
    </w:pPr>
    ${runs.join("")}
  </w:p>`;
}

function bulletXml(text: string): string {
  const runs = parseBoldSegments(text)
    .map((seg) => runXml(seg.text, { bold: seg.bold, sizeHalfPt: 20 }))
    .join("");
  return `<w:p>
    <w:pPr>
      <w:spacing w:before="0" w:after="35" w:line="248" w:lineRule="auto"/>
      <w:ind w:left="280" w:hanging="170"/>
    </w:pPr>
    ${runXml("•  ", { bold: true, sizeHalfPt: 20 })}
    ${runs}
  </w:p>`;
}

function labeledLineXml(label: string, value: string): string {
  return `<w:p>
    <w:pPr>
      <w:spacing w:before="0" w:after="40" w:line="248" w:lineRule="auto"/>
    </w:pPr>
    ${runXml(label, { bold: true, sizeHalfPt: 20 })}
    ${runXml(value, { sizeHalfPt: 20 })}
  </w:p>`;
}

export async function generateAtsDocxBuffer(cv: TailoredCV): Promise<Buffer> {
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

  const paragraphs: string[] = [];

  // Header Name
  paragraphs.push(`<w:p>
    <w:pPr>
      <w:spacing w:before="0" w:after="30" w:line="240" w:lineRule="auto"/>
    </w:pPr>
    ${runXml((cv.header.fullName || "").toUpperCase(), { bold: true, sizeHalfPt: 32 })}
  </w:p>`);

  // Target Role Mirror Headline
  if (cv.header.targetHeadline) {
    paragraphs.push(`<w:p>
      <w:pPr>
        <w:spacing w:before="0" w:after="30" w:line="240" w:lineRule="auto"/>
      </w:pPr>
      ${runXml(cv.header.targetHeadline, { bold: true, sizeHalfPt: 21, color: "222222" })}
    </w:p>`);
  }

  // Header Contact Line with bottom rule
  paragraphs.push(`<w:p>
    <w:pPr>
      <w:spacing w:before="0" w:after="80" w:line="240" w:lineRule="auto"/>
      <w:pBdr>
        <w:bottom w:val="single" w:sz="10" w:space="4" w:color="000000"/>
      </w:pBdr>
    </w:pPr>
    ${runXml(cv.header.contactLine || "", { sizeHalfPt: 18 })}
  </w:p>`);

  // Summary (PERFIL PROFESIONAL)
  if (cv.summary) {
    paragraphs.push(sectionHeaderXml(labels.summary));
    paragraphs.push(`<w:p>
      <w:pPr>
        <w:spacing w:before="0" w:after="60" w:line="250" w:lineRule="auto"/>
        <w:jc w:val="both"/>
      </w:pPr>
      ${runXml(cv.summary, { sizeHalfPt: 20 })}
    </w:p>`);
  }

  // Experience (EXPERIENCIA LABORAL)
  if (cv.experiences.length > 0) {
    paragraphs.push(sectionHeaderXml(labels.experience));
    for (const exp of cv.experiences) {
      paragraphs.push(roleRowXml(`${exp.company} — ${exp.role}`, null, exp.dateRange || ""));
      for (const b of exp.bullets) {
        paragraphs.push(bulletXml(b));
      }
    }
  }

  // Projects (PROYECTOS)
  if (cv.projects.length > 0) {
    paragraphs.push(sectionHeaderXml(labels.projects));
    for (const proj of cv.projects) {
      paragraphs.push(
        roleRowXml(
          proj.name,
          proj.context ? ` — ${proj.context}` : null,
          proj.dateRange || ""
        )
      );
      for (const b of proj.bullets) {
        paragraphs.push(bulletXml(b));
      }
    }
  }

  // Education (EDUCACIÓN)
  if (cv.education.length > 0) {
    paragraphs.push(sectionHeaderXml(labels.education));
    for (const edu of cv.education) {
      const rest = [edu.institution, edu.details].filter(Boolean).join(" | ");
      paragraphs.push(roleRowXml(edu.degree, rest ? ` — ${rest}` : null, edu.dateRange || ""));
    }
  }

  // Technical Skills (HABILIDADES TÉCNICAS)
  if (cv.skills.length > 0) {
    paragraphs.push(sectionHeaderXml(labels.skills));
    for (const sk of cv.skills) {
      paragraphs.push(labeledLineXml(`${sk.category}: `, sk.items));
    }
  }

  // Certifications & Languages
  if (cv.certifications.length > 0 || cv.languages.length > 0) {
    const title =
      cv.certifications.length > 0 && cv.languages.length > 0
        ? labels.certAndLang
        : cv.certifications.length > 0
          ? labels.certifications
          : labels.languages;
    paragraphs.push(sectionHeaderXml(title));

    if (cv.certifications.length > 0) {
      paragraphs.push(
        labeledLineXml(
          isEn ? "Certifications: " : "Certificaciones: ",
          cv.certifications.join(" | ")
        )
      );
    }
    if (cv.languages.length > 0) {
      paragraphs.push(
        labeledLineXml(isEn ? "Languages: " : "Idiomas: ", cv.languages.join(" | "))
      );
    }
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphs.join("\n")}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="576" w:right="648" w:bottom="576" w:left="648" w:header="360" w:footer="360" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
        <w:sz w:val="20"/>
        <w:szCs w:val="20"/>
        <w:color w:val="000000"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
</w:styles>`;

  const zip = new JSZip();
  zip.file("[Content_Types].xml", contentTypesXml);
  zip.file("_rels/.rels", rootRelsXml);
  zip.file("word/_rels/document.xml.rels", docRelsXml);
  zip.file("word/styles.xml", stylesXml);
  zip.file("word/document.xml", documentXml);

  return await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
