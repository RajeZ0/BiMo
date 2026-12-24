import { NextRequest, NextResponse } from "next/server";
import * as cheerio from "cheerio";
import { Type, type Schema } from "@google/genai";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/apiError";
import { generateStructuredJson, isGeminiConfigured } from "@/lib/gemini";
import type { MasterProfile } from "@/types/master-profile";
import type { DiscoveredVacancy, PortalSearchLink } from "@/types/vacancy";

interface ZonePreset {
  id: string;
  label: string;
  linkedinLocation: string;
  defaultModality?: "any" | "presencial" | "hibrido" | "remoto" | "hibrido_remoto";
  occSlug: string;
  indeedLoc: string;
  computrabajoSlug: string;
}

interface CareerTrackPreset {
  id: string;
  label: string;
  queries: string[];
  portalKeyword: string;
}

const ZONES: Record<string, ZonePreset> = {
  toluca: {
    id: "toluca",
    label: "Toluca",
    linkedinLocation: "Toluca, México, Mexico",
    occSlug: "en-estado-de-mexico/en-toluca",
    indeedLoc: "Toluca, Méx.",
    computrabajoSlug: "en-estado-de-mexico-en-toluca",
  },
  lerma: {
    id: "lerma",
    label: "Lerma",
    linkedinLocation: "Lerma, México, Mexico",
    occSlug: "en-estado-de-mexico/en-lerma",
    indeedLoc: "Lerma, Méx.",
    computrabajoSlug: "en-estado-de-mexico-en-lerma",
  },
  edomex_hibrido: {
    id: "edomex_hibrido",
    label: "Estado de México (Híbrido)",
    linkedinLocation: "State of Mexico, Mexico",
    defaultModality: "hibrido",
    occSlug: "en-estado-de-mexico",
    indeedLoc: "Estado de México",
    computrabajoSlug: "en-estado-de-mexico",
  },
  cdmx_hibrido: {
    id: "cdmx_hibrido",
    label: "CDMX (Híbrido)",
    linkedinLocation: "Mexico City, Mexico",
    defaultModality: "hibrido",
    occSlug: "en-ciudad-de-mexico",
    indeedLoc: "Ciudad de México",
    computrabajoSlug: "en-ciudad-de-mexico-df",
  },
  remoto_mx: {
    id: "remoto_mx",
    label: "Remoto (México)",
    linkedinLocation: "Mexico",
    defaultModality: "remoto",
    occSlug: "",
    indeedLoc: "Remoto",
    computrabajoSlug: "",
  },
};

const CAREER_TRACKS: Record<string, CareerTrackPreset> = {
  datos_dba: {
    id: "datos_dba",
    label: "Datos / DBA / BI",
    queries: ["Analista de Datos SQL", "DBA Base de Datos", "Power BI Datos"],
    portalKeyword: "Analista de Datos SQL",
  },
  soporte_ti: {
    id: "soporte_ti",
    label: "Soporte TI / Infraestructura",
    queries: ["Soporte TI", "Ingeniero de Soporte Sistemas", "Administrador Sistemas Linux"],
    portalKeyword: "Soporte TI",
  },
  desarrollo: {
    id: "desarrollo",
    label: "Desarrollo / Full Stack / QA",
    queries: ["Desarrollador Full Stack", "Desarrollador Software Jr", "QA Tester TI"],
    portalKeyword: "Desarrollador Full Stack",
  },
  automatizacion: {
    id: "automatizacion",
    label: "Automatización / Power Platform",
    queries: ["Power Platform Power Automate", "Automatizacion de Procesos TI", "Soporte Aplicativos"],
    portalKeyword: "Power Automate",
  },
  proyectos_ciber: {
    id: "proyectos_ciber",
    label: "Proyectos TI / Ciberseguridad",
    queries: ["Analista Proyectos TI", "Ciberseguridad Jr", "Consultor TI Jr"],
    portalKeyword: "Proyectos TI",
  },
};

function mapModalityToLinkedInParam(modality: string): { f_WT: string; label: string } {
  switch (modality) {
    case "presencial":
      return { f_WT: "1", label: "Presencial" };
    case "remoto":
      return { f_WT: "2", label: "Remoto" };
    case "hibrido":
      return { f_WT: "3", label: "Híbrido" };
    case "hibrido_remoto":
      return { f_WT: "2,3", label: "Híbrido / Remoto" };
    default:
      return { f_WT: "", label: "Cualquier modalidad" };
  }
}

function mapRecencyToParam(recency: string): string {
  if (recency === "24h") return "r86400";
  if (recency === "7d") return "r604800";
  return "r2592000";
}

async function fetchLinkedInJobs(params: {
  keywords: string;
  zone: ZonePreset;
  trackLabel?: string;
  modality: string;
  recency: string;
}): Promise<{ jobs: DiscoveredVacancy[]; rateLimited: boolean }> {
  const effectiveModality =
    params.zone.defaultModality && params.modality === "auto"
      ? params.zone.defaultModality
      : params.modality === "auto"
        ? "any"
        : params.modality;

  const { f_WT, label: modalityLabel } = mapModalityToLinkedInParam(effectiveModality);
  const f_TPR = mapRecencyToParam(params.recency);

  const searchParams = new URLSearchParams({
    keywords: params.keywords,
    location: params.zone.linkedinLocation,
    f_TPR,
    start: "0",
  });
  if (f_WT) searchParams.set("f_WT", f_WT);

  const url = `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?${searchParams.toString()}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "es-MX,es;q=0.9,en;q=0.8",
      },
    });

    if (res.status === 429) {
      return { jobs: [], rateLimited: true };
    }
    if (!res.ok) {
      return { jobs: [], rateLimited: false };
    }

    const html = await res.text();
    const $ = cheerio.load(html);
    const jobs: DiscoveredVacancy[] = [];

    $("li").each((_, el) => {
      const card = $(el);
      const title = card.find(".base-search-card__title").text().trim();
      const company = card.find(".base-search-card__subtitle").text().trim();
      const location = card.find(".job-search-card__location").text().trim();
      const rawHref = card.find("a.base-card__full-link").attr("href") || "";
      const cleanUrl = rawHref.split("?")[0];
      const postedText =
        card.find("time").text().trim() ||
        card.find("time").attr("datetime") ||
        "Reciente";

      if (title && company && cleanUrl) {
        jobs.push({
          id: cleanUrl,
          title,
          company,
          location: location || params.zone.label,
          zoneTag: params.zone.label,
          trackTag: params.trackLabel,
          modalityLabel:
            effectiveModality === "any" ? "Ver en vacante" : modalityLabel,
          postedText,
          url: cleanUrl,
          source: "LinkedIn",
        });
      }
    });

    return { jobs, rateLimited: false };
  } catch {
    return { jobs: [], rateLimited: false };
  } finally {
    clearTimeout(timeout);
  }
}

function buildPortalLinks(
  keywords: string,
  selectedZones: ZonePreset[],
  modality: string
): PortalSearchLink[] {
  const primaryZone = selectedZones[0] || ZONES.toluca;
  const qEnc = encodeURIComponent(keywords);
  const qSlug = keywords
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  const { f_WT } = mapModalityToLinkedInParam(
    modality === "auto" ? primaryZone.defaultModality || "any" : modality
  );

  const liParams = new URLSearchParams({
    keywords,
    location: primaryZone.linkedinLocation,
  });
  if (f_WT) liParams.set("f_WT", f_WT);

  const occUrl = primaryZone.occSlug
    ? `https://www.occ.com.mx/empleos/de-${qSlug}/${primaryZone.occSlug}/`
    : `https://www.occ.com.mx/empleos/de-${qSlug}/`;

  const indeedUrl = `https://mx.indeed.com/jobs?q=${qEnc}&l=${encodeURIComponent(
    primaryZone.indeedLoc
  )}`;

  const compUrl = primaryZone.computrabajoSlug
    ? `https://mx.computrabajo.com/trabajo-de-${qSlug}-${primaryZone.computrabajoSlug}`
    : `https://mx.computrabajo.com/trabajo-de-${qSlug}`;

  return [
    {
      portal: "LinkedIn",
      label: `LinkedIn · ${keywords} (${primaryZone.label})`,
      url: `https://www.linkedin.com/jobs/search/?${liParams.toString()}`,
    },
    {
      portal: "OCCMundial",
      label: `OCC · ${keywords} (${primaryZone.label})`,
      url: occUrl,
    },
    {
      portal: "Indeed México",
      label: `Indeed · ${keywords} (${primaryZone.label})`,
      url: indeedUrl,
    },
    {
      portal: "Computrabajo",
      label: `Computrabajo · ${keywords} (${primaryZone.label})`,
      url: compUrl,
    },
  ];
}

const rankingSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    rankings: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          index: { type: Type.INTEGER },
          fitLevel: { type: Type.STRING, enum: ["alta", "media", "baja"] },
          fitScore: { type: Type.INTEGER },
          trackTag: { type: Type.STRING },
          fitReason: { type: Type.STRING },
        },
        required: ["index", "fitLevel", "fitScore", "trackTag", "fitReason"],
      },
    },
  },
  required: ["rankings"],
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const mode = body.mode === "career_radar" ? "career_radar" : "keyword";
    const keywords = String(body.keywords || "").trim();
    const trackIds = Array.isArray(body.tracks)
      ? (body.tracks as string[])
      : ["datos_dba", "soporte_ti", "desarrollo", "automatizacion"];
    const zoneIds =
      Array.isArray(body.zones) && body.zones.length > 0
        ? (body.zones as string[])
        : ["toluca", "lerma", "cdmx_hibrido"];
    const modality = String(body.modality || "auto");
    const recency = String(body.recency || "30d");

    const selectedZones = zoneIds
      .map((id) => ZONES[id])
      .filter((z): z is ZonePreset => Boolean(z))
      .slice(0, 4);
    if (selectedZones.length === 0) selectedZones.push(ZONES.toluca);

    // Build a smart polite fetch plan (max 5 external requests per click to avoid rate-limiting)
    const fetchPlan: Array<{ keywords: string; zone: ZonePreset; trackLabel?: string }> = [];
    let primaryPortalKeyword = keywords || "Ingeniero en Computacion";

    if (mode === "career_radar") {
      const selectedTracks = trackIds
        .map((id) => CAREER_TRACKS[id])
        .filter((t): t is CareerTrackPreset => Boolean(t));
      const activeTracks =
        selectedTracks.length > 0
          ? selectedTracks
          : [CAREER_TRACKS.datos_dba, CAREER_TRACKS.soporte_ti, CAREER_TRACKS.desarrollo];

      primaryPortalKeyword = activeTracks[0].portalKeyword;

      if (activeTracks.length === 1) {
        // Focused single career track (e.g., only Datos/DBA): query top 2 sub-queries across top zones
        const track = activeTracks[0];
        for (let zi = 0; zi < selectedZones.length && fetchPlan.length < 5; zi++) {
          fetchPlan.push({
            keywords: track.queries[zi % track.queries.length],
            zone: selectedZones[zi],
            trackLabel: track.label,
          });
        }
        // If only 1 zone selected, also run 2nd query of that track (e.g., DBA + Analista de Datos)
        if (selectedZones.length === 1 && track.queries.length > 1) {
          fetchPlan.push({
            keywords: track.queries[1],
            zone: selectedZones[0],
            trackLabel: track.label,
          });
          if (track.queries[2]) {
            fetchPlan.push({
              keywords: track.queries[2],
              zone: selectedZones[0],
              trackLabel: track.label,
            });
          }
        }
      } else {
        // Multi-track Radar: spread across selected tracks & selected zones cleanly (up to 5 calls)
        for (let ti = 0; ti < activeTracks.length && fetchPlan.length < 5; ti++) {
          const track = activeTracks[ti];
          const zone = selectedZones[ti % selectedZones.length];
          fetchPlan.push({
            keywords: track.queries[0],
            zone,
            trackLabel: track.label,
          });
        }
      }
    } else {
      if (!keywords) {
        return NextResponse.json(
          { error: "Ingresa un rol o palabra clave, o usa el Radar por Carrera." },
          { status: 400 }
        );
      }
      for (const zone of selectedZones) {
        fetchPlan.push({ keywords, zone });
      }
    }

    const allJobs: DiscoveredVacancy[] = [];
    let anyRateLimited = false;

    for (let i = 0; i < fetchPlan.length; i++) {
      const step = fetchPlan[i];
      const { jobs, rateLimited } = await fetchLinkedInJobs({
        keywords: step.keywords,
        zone: step.zone,
        trackLabel: step.trackLabel,
        modality,
        recency,
      });
      if (rateLimited) anyRateLimited = true;
      allJobs.push(...jobs.slice(0, 7));
      if (i < fetchPlan.length - 1) {
        await new Promise((r) => setTimeout(r, 320));
      }
    }

    // Deduplicate
    const seen = new Set<string>();
    const uniqueJobs: DiscoveredVacancy[] = [];
    for (const job of allJobs) {
      const sig = `${job.title.toLowerCase()}::${job.company.toLowerCase()}`;
      if (seen.has(job.url) || seen.has(sig)) continue;
      seen.add(job.url);
      seen.add(sig);
      uniqueJobs.push(job);
    }

    const topCandidates = uniqueJobs.slice(0, 24);

    // Rank & classify every real job against the user's Master Profile
    if (topCandidates.length > 0 && isGeminiConfigured()) {
      const record = await prisma.masterProfile.findUnique({ where: { id: "default" } });
      if (record) {
        try {
          const profile = JSON.parse(record.profileJson) as MasterProfile;
          const compactProfile = {
            headline: profile.basics.headline,
            education: profile.education.map((e) => `${e.degree} (${e.institution})`),
            targetRoles: profile.preferences.targetRoles,
            skills: profile.skills,
            experiences: profile.experiences.map((e) => ({
              company: e.company,
              role: e.role,
              technologies: e.technologies,
            })),
            certifications: profile.certifications.map((c) => c.name),
            languages: profile.languages,
          };

          const jobListText = topCandidates
            .map(
              (j, idx) =>
                `[${idx}] ${j.title} | ${j.company} | ${j.location} (${j.modalityLabel})`
            )
            .join("\n");

          const ranked = await generateStructuredJson<{
            rankings: Array<{
              index: number;
              fitLevel: "alta" | "media" | "baja";
              fitScore: number;
              trackTag: string;
              fitReason: string;
            }>;
          }>({
            systemInstruction: `Eres un orientador de carrera ATS para un Ingeniero en Computación (UAEMex) con experiencia en Soporte TI, Automatización Power Platform, Desarrollo Full Stack (TypeScript/Next.js/Laravel/PostgreSQL/Docker), SQL/Datos, Linux/Redes e Inglés C1.
Evalúa del 0 al 100 qué tan afín es cada vacante real encontrada respecto a su Perfil Maestro (considerando seniority: recién egresado/junior vs senior/director).
- "trackTag": clasifica cada vacante en una etiqueta corta de rama de carrera: "Datos / DBA / BI", "Soporte TI / Infra", "Desarrollo / Full Stack", "Automatización / Power", "Proyectos TI / QA", o "Ciberseguridad / Redes".
- Da "alta" (75-100) a vacantes junior/analista/especialista jr alineadas a su stack real (SQL/DBA, Datos, Full Stack, Soporte TI, Power Platform, Proyectos TI).
- Da "media" (50-74) a vacantes parcialmente afines o ligeramente arriba de su seniority.
- Da "baja" (<50) a puestos muy senior (Manager, Director, Architect, +5 años) o ajenos.
- "fitReason": máximo 15 palabras concretas en español explicando qué parte de su perfil encaja. Sin emojis.`,
            prompt: `PERFIL DEL CANDIDATO:\n${JSON.stringify(compactProfile)}\n\nVACANTES REALES ENCONTRADAS:\n${jobListText}`,
            responseSchema: rankingSchema,
            temperature: 0.15,
          });

          const rankMap = new Map(ranked.rankings.map((r) => [r.index, r]));
          topCandidates.forEach((job, idx) => {
            const r = rankMap.get(idx);
            if (r) {
              job.fitLevel = r.fitLevel;
              job.fitScore = Math.max(0, Math.min(100, Math.round(r.fitScore)));
              job.trackTag = r.trackTag || job.trackTag;
              job.fitReason = r.fitReason;
            }
          });

          topCandidates.sort((a, b) => (b.fitScore ?? 0) - (a.fitScore ?? 0));
        } catch (err) {
          console.warn("[Vacancy Discover] Gemini ranking skipped:", err);
        }
      }
    }

    const portalLinks = buildPortalLinks(primaryPortalKeyword, selectedZones, modality);
    const notice =
      topCandidates.length === 0
        ? anyRateLimited
          ? "LinkedIn limitó temporalmente la consulta automática. Usa los enlaces directos filtrados abajo (OCCMundial, Indeed, Computrabajo, LinkedIn) o intenta en unos segundos."
          : "No se encontraron vacantes recientes con esa combinación exacta. Prueba ampliando las ramas o usa los enlaces directos a portales."
        : anyRateLimited
          ? "Algunas consultas tuvieron límite temporal; se muestran las vacantes obtenidas y los accesos directos."
          : null;

    return NextResponse.json({
      jobs: topCandidates,
      portalLinks,
      notice,
    });
  } catch (error) {
    return handleApiError(error, "No se pudo ejecutar la búsqueda de vacantes.");
  }
}
