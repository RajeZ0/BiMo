import type { TailoredCV } from "@/types/tailored-cv";
import type { VacancyAnalysis } from "@/types/vacancy";

export interface AtsQualityCheck {
  id: string;
  label: string;
  status: "pass" | "warn";
  detail: string;
}

export interface AtsAuditReport {
  keywordCoverage: number;
  totalVacancyKeywords: number;
  presentKeywords: Array<{ keyword: string; importance: "alta" | "media" }>;
  absentKeywords: Array<{ keyword: string; importance: "alta" | "media" }>;
  softwarePresent: string[];
  softwareAbsent: Array<{ name: string; importance: "obligatorio" | "deseable" }>;
  wordCount: number;
  bulletsTotal: number;
  bulletsWithMetrics: number;
  checks: AtsQualityCheck[];
}

function normalize(str: string): string {
  return (str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\*\*/g, "")
    .toLowerCase();
}

export function stripBoldMarkers(str: string): string {
  return (str || "").replace(/\*\*/g, "");
}

export function auditTailoredCv(
  cv: TailoredCV,
  analysis: VacancyAnalysis | null
): AtsAuditReport {
  const allBullets = [
    ...cv.experiences.flatMap((e) => e.bullets),
    ...cv.projects.flatMap((p) => p.bullets),
  ];

  const fullTextParts = [
    cv.header.fullName,
    cv.header.targetHeadline || "",
    cv.header.contactLine,
    cv.summary,
    ...cv.experiences.flatMap((e) => [e.company, e.role, e.dateRange, ...e.bullets]),
    ...cv.projects.flatMap((p) => [p.name, p.context, p.dateRange, ...p.bullets]),
    ...cv.education.flatMap((ed) => [ed.degree, ed.institution, ed.details, ed.dateRange]),
    ...cv.skills.flatMap((s) => [s.category, s.items]),
    ...cv.certifications,
    ...cv.languages,
  ];

  const plainFullText = stripBoldMarkers(fullTextParts.join(" "));
  const normFullText = normalize(plainFullText);
  const wordCount = plainFullText.split(/\s+/).filter(Boolean).length;

  // Deduplicate vacancy keywords from analysis
  const kwMap = new Map<string, "alta" | "media">();
  if (analysis) {
    for (const kw of [...(analysis.matchedKeywords || []), ...(analysis.missingKeywords || [])]) {
      const clean = kw.keyword.trim();
      if (!clean) continue;
      const key = normalize(clean);
      const prev = kwMap.get(key);
      if (!prev || kw.importance === "alta") {
        kwMap.set(key, kw.importance);
      }
    }
  }

  const presentKeywords: Array<{ keyword: string; importance: "alta" | "media" }> = [];
  const absentKeywords: Array<{ keyword: string; importance: "alta" | "media" }> = [];

  if (analysis) {
    const seen = new Set<string>();
    for (const kw of [...(analysis.matchedKeywords || []), ...(analysis.missingKeywords || [])]) {
      const clean = kw.keyword.trim();
      const key = normalize(clean);
      if (!clean || seen.has(key)) continue;
      seen.add(key);

      const importance = kwMap.get(key) || kw.importance;
      // Check whole phrase OR primary token before parenthesis e.g. "SQL (PostgreSQL)" -> "sql"
      const primaryToken = key.replace(/\s*\([^)]*\)/g, "").trim();
      const found =
        normFullText.includes(key) ||
        (primaryToken.length >= 2 && normFullText.includes(primaryToken));

      if (found) {
        presentKeywords.push({ keyword: clean, importance });
      } else {
        absentKeywords.push({ keyword: clean, importance });
      }
    }
  }

  // Sort high priority first
  const byImportance = (
    a: { importance: "alta" | "media" },
    b: { importance: "alta" | "media" }
  ) => (a.importance === b.importance ? 0 : a.importance === "alta" ? -1 : 1);
  presentKeywords.sort(byImportance);
  absentKeywords.sort(byImportance);

  const totalVacancyKeywords = presentKeywords.length + absentKeywords.length;
  // Weighted score gives high-priority keywords 2x weight
  let earnedWeight = 0;
  let totalWeight = 0;
  for (const k of presentKeywords) {
    const w = k.importance === "alta" ? 2 : 1;
    earnedWeight += w;
    totalWeight += w;
  }
  for (const k of absentKeywords) {
    totalWeight += k.importance === "alta" ? 2 : 1;
  }
  const keywordCoverage = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;

  const softwarePresent: string[] = [];
  const softwareAbsent: Array<{ name: string; importance: "obligatorio" | "deseable" }> = [];
  if (analysis?.requiredSoftware) {
    const seenSw = new Set<string>();
    for (const sw of analysis.requiredSoftware) {
      const clean = sw.name.trim();
      const key = normalize(clean);
      if (!clean || seenSw.has(key)) continue;
      seenSw.add(key);
      if (normFullText.includes(key)) {
        softwarePresent.push(clean);
      } else {
        softwareAbsent.push({ name: clean, importance: sw.importance });
      }
    }
  }

  // Quality checks
  const checks: AtsQualityCheck[] = [];

  // 0. Required Software check (when vacancy lists software)
  if (softwarePresent.length + softwareAbsent.length > 0) {
    const missingMandatory = softwareAbsent.filter((s) => s.importance === "obligatorio");
    checks.push({
      id: "software",
      label: "Software solicitado por la vacante",
      status: missingMandatory.length === 0 ? "pass" : "warn",
      detail:
        missingMandatory.length === 0
          ? `${softwarePresent.length} software(s) de la vacante cubiertos en el CV.`
          : `Faltan software clave en el CV: ${missingMandatory.map((s) => s.name).join(", ")}.`,
    });
  }

  // 1. Target Headline check
  checks.push({
    id: "headline",
    label: "Titular espejo del puesto",
    status: cv.header.targetHeadline && cv.header.targetHeadline.trim().length > 4 ? "pass" : "warn",
    detail:
      cv.header.targetHeadline && cv.header.targetHeadline.trim().length > 4
        ? "Incluye titular alineado debajo del nombre."
        : "Agrega un titular profesional debajo de tu nombre con el rol objetivo.",
  });

  // 2. Date formatting (no raw YYYY-MM)
  const allDates = [
    ...cv.experiences.map((e) => e.dateRange),
    ...cv.projects.map((p) => p.dateRange),
  ];
  const hasIsoDates = allDates.some((d) => /\b20\d{2}-\d{2}\b/.test(d || ""));
  checks.push({
    id: "dates",
    label: "Fechas legibles para ATS",
    status: hasIsoDates ? "warn" : "pass",
    detail: hasIsoDates
      ? "Se detectaron fechas en formato crudo (YYYY-MM). Conviene usar 'Abr 2026 – Dic 2026'."
      : "Todas las fechas están en formato legible estándar.",
  });

  // 3. Metrics density in bullets
  const bulletsWithMetrics = allBullets.filter((b) => /\d/.test(stripBoldMarkers(b))).length;
  const metricRatio = allBullets.length > 0 ? bulletsWithMetrics / allBullets.length : 0;
  checks.push({
    id: "metrics",
    label: "Evidencia cuantificable (XYZ)",
    status: metricRatio >= 0.4 ? "pass" : "warn",
    detail: `${bulletsWithMetrics} de ${allBullets.length} bullets incluyen cifras/volúmenes visibles.`,
  });

  // 4. Weak phrases / clichés / raw markdown in summary
  const weakPatterns = [
    /responsable de\b/i,
    /encargado de\b/i,
    /apoy[eé] en\b/i,
    /ayud[eé] en\b/i,
    /particip[eé] en\b/i,
    /proactiv[oa]\b/i,
    /trabajo en equipo\b/i,
    /s[oó]lida experiencia\b/i,
    /probada capacidad\b/i,
    /alta demanda\b/i,
    /formaci[oó]n integral\b/i,
    /pasi[oó]n por\b/i,
    /diversas marcas\b/i,
    /herramientas de gesti[oó]n y metodolog[ií]as estructuradas/i,
  ];
  const textsToCheck = [cv.summary, ...allBullets];
  const weakHits = textsToCheck.filter((t) =>
    weakPatterns.some((rx) => rx.test(stripBoldMarkers(t)))
  );
  checks.push({
    id: "weak_verbs",
    label: "Sin frases débiles ni relleno",
    status: weakHits.length === 0 ? "pass" : "warn",
    detail:
      weakHits.length === 0
        ? "Redacción directa, sin clichés ni verbos pasivos."
        : `${weakHits.length} línea(s) contienen relleno o verbos pasivos ('sólida experiencia', 'probada capacidad', 'alta demanda', 'apoyé en'). Usa 'Reforzar CV'.`,
  });

  // 5. No duplicate company in Projects vs Experience
  const expCompanies = new Set(cv.experiences.map((e) => normalize(e.company)).filter(Boolean));
  const dupProject = cv.projects.find((p) => {
    const ctx = normalize(p.context);
    return ctx && Array.from(expCompanies).some((c) => c.length > 2 && ctx.includes(c));
  });
  checks.push({
    id: "dup_projects",
    label: "Sin duplicar experiencia en Proyectos",
    status: dupProject ? "warn" : "pass",
    detail: dupProject
      ? `"${dupProject.name}" repite empresa que ya está en Experiencia Laboral.`
      : "Proyectos complementa sin repetir Experiencia Laboral.",
  });

  // 6. No duplicate skills
  const allSkillTokens = cv.skills
    .flatMap((s) => s.items.split(","))
    .map((t) => normalize(t.trim()))
    .filter(Boolean);
  const dupSkills = allSkillTokens.filter((t, idx) => allSkillTokens.indexOf(t) !== idx);
  checks.push({
    id: "dup_skills",
    label: "Habilidades técnicas limpias",
    status: dupSkills.length === 0 ? "pass" : "warn",
    detail:
      dupSkills.length === 0
        ? "Sin habilidades repetidas."
        : `Habilidades duplicadas detectadas: ${Array.from(new Set(dupSkills)).join(", ")}.`,
  });

  // 7. Experience breadth check (avoid sparse 2-job resumes)
  checks.push({
    id: "exp_depth",
    label: "Trayectoria sustancial en 1 página",
    status: cv.experiences.length >= 4 && wordCount >= 430 ? "pass" : "warn",
    detail:
      cv.experiences.length >= 4 && wordCount >= 430
        ? `${cv.experiences.length} experiencias incluidas (${wordCount} palabras).`
        : `Solo incluye ${cv.experiences.length} experiencia(s) (${wordCount} palabras). Usa 'Reforzar CV' para rescatar tu trayectoria completa (4–5 puestos).`,
  });

  return {
    keywordCoverage,
    totalVacancyKeywords,
    presentKeywords,
    absentKeywords,
    softwarePresent,
    softwareAbsent,
    wordCount,
    bulletsTotal: allBullets.length,
    bulletsWithMetrics,
    checks,
  };
}
