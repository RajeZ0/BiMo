"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  Building2,
  Clock,
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Search,
  Sparkles,
} from "lucide-react";
import type { MasterProfile } from "@/types/master-profile";
import type { DiscoveredVacancy, PortalSearchLink } from "@/types/vacancy";

interface VacancyExplorerProps {
  profile: MasterProfile | null;
  onSelectForTailoring: (job: {
    company: string;
    roleTitle: string;
    vacancyUrl: string;
  }) => void;
}

const ZONE_OPTIONS = [
  { id: "toluca", label: "Toluca" },
  { id: "lerma", label: "Lerma" },
  { id: "edomex_hibrido", label: "Estado de México (Híbrido)" },
  { id: "cdmx_hibrido", label: "CDMX (Híbrido)" },
  { id: "remoto_mx", label: "Remoto (México)" },
];

const CAREER_TRACK_OPTIONS = [
  {
    id: "datos_dba",
    label: "Datos / DBA / BI",
    hint: "SQL, PostgreSQL, Power BI, Analista de Datos, DBA",
  },
  {
    id: "desarrollo",
    label: "Desarrollo / Full Stack / QA",
    hint: "TypeScript, Next.js, React, Laravel, Docker, QA",
  },
  {
    id: "soporte_ti",
    label: "Soporte TI / Infraestructura",
    hint: "Service Desk, ITIL, Linux, Windows Server, Redes",
  },
  {
    id: "automatizacion",
    label: "Automatización / Power Platform",
    hint: "Power Apps, Power Automate, SharePoint, SAP",
  },
  {
    id: "proyectos_ciber",
    label: "Proyectos TI / Ciberseguridad",
    hint: "Scrum, PMO Jr, Consultoría TI, Seguridad",
  },
];

const DEFAULT_ROLE_CHIPS = [
  "Analista de Datos",
  "DBA PostgreSQL SQL",
  "Desarrollador Full Stack Jr",
  "Power Platform",
  "Soporte TI",
  "Business Intelligence Power BI",
  "Gestión de Proyectos TI",
  "QA Tester",
];

export function VacancyExplorer({
  profile,
  onSelectForTailoring,
}: VacancyExplorerProps) {
  const suggestedRoles = Array.from(
    new Set([...(profile?.preferences.targetRoles || []), ...DEFAULT_ROLE_CHIPS])
  ).slice(0, 8);

  const [searchMode, setSearchMode] = useState<"career_radar" | "keyword">("career_radar");
  const [selectedTracks, setSelectedTracks] = useState<string[]>([
    "datos_dba",
    "desarrollo",
    "soporte_ti",
    "automatizacion",
  ]);
  const [keywords, setKeywords] = useState(suggestedRoles[0] || "Analista de Datos");
  const [selectedZones, setSelectedZones] = useState<string[]>([
    "toluca",
    "lerma",
    "cdmx_hibrido",
  ]);
  const [modality, setModality] = useState<
    "auto" | "hibrido" | "presencial" | "remoto" | "hibrido_remoto"
  >("auto");
  const [recency, setRecency] = useState<"24h" | "7d" | "30d">("30d");

  const [loading, setLoading] = useState(false);
  const [jobs, setJobs] = useState<DiscoveredVacancy[]>([]);
  const [resultTrackFilter, setResultTrackFilter] = useState<string>("all");
  const [portalLinks, setPortalLinks] = useState<PortalSearchLink[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const toggleZone = (id: string) => {
    setSelectedZones((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((z) => z !== id) : prev;
      }
      return [...prev, id].slice(0, 4);
    });
  };

  const toggleTrack = (id: string) => {
    setSelectedTracks((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((t) => t !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const runSearch = async (opts?: {
    overrideMode?: "career_radar" | "keyword";
    overrideKeywords?: string;
    overrideTracks?: string[];
  }) => {
    const modeToUse = opts?.overrideMode ?? searchMode;
    const kwToUse = (opts?.overrideKeywords ?? keywords).trim();
    const tracksToUse = opts?.overrideTracks ?? selectedTracks;

    if (modeToUse === "keyword" && !kwToUse) return;

    setLoading(true);
    setError(null);
    setNotice(null);
    setHasSearched(true);
    setResultTrackFilter("all");

    try {
      const res = await fetch("/api/vacancy/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: modeToUse,
          keywords: kwToUse,
          tracks: tracksToUse,
          zones: selectedZones,
          modality,
          recency,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al buscar vacantes.");

      setJobs(data.jobs || []);
      setPortalLinks(data.portalLinks || []);
      setNotice(data.notice || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar las vacantes.");
    } finally {
      setLoading(false);
    }
  };

  const availableResultTracks = useMemo(() => {
    const set = new Set<string>();
    jobs.forEach((j) => {
      if (j.trackTag) set.add(j.trackTag);
    });
    return Array.from(set);
  }, [jobs]);

  const displayedJobs = useMemo(() => {
    if (resultTrackFilter === "all") return jobs;
    return jobs.filter((j) => j.trackTag === resultTrackFilter);
  }, [jobs, resultTrackFilter]);

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-zinc-200 pb-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Radar de Vacantes — Ingeniería en Computación
          </span>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-950">
            Explorar Vacantes por Carrera y Zona
          </h2>
          <p className="text-xs text-zinc-600">
            Descubre vacantes reales en <strong>Datos/DBA, Desarrollo, Soporte TI, Automatización y Proyectos</strong>{" "}
            en Toluca, Lerma, EdoMex híbrido, CDMX híbrido o remoto, ordenadas por afinidad con tu
            Perfil Maestro.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex rounded border border-zinc-200 bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setSearchMode("career_radar")}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium ${
              searchMode === "career_radar"
                ? "bg-zinc-950 text-white"
                : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            Radar por Carrera
          </button>
          <button
            type="button"
            onClick={() => setSearchMode("keyword")}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium ${
              searchMode === "keyword"
                ? "bg-zinc-950 text-white"
                : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            Búsqueda puntual
          </button>
        </div>
      </div>

      {/* Search & Filters Card */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSearch();
        }}
        className="space-y-3 rounded border border-zinc-200 bg-white p-4"
      >
        {searchMode === "career_radar" ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-800">
                Ramas de Ingeniería en Computación a explorar:
              </span>
              <button
                type="button"
                onClick={() => setSelectedTracks(CAREER_TRACK_OPTIONS.map((t) => t.id))}
                className="text-[11px] font-medium text-zinc-600 hover:text-zinc-950 underline"
              >
                Seleccionar todas
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {CAREER_TRACK_OPTIONS.map((track) => {
                const active = selectedTracks.includes(track.id);
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => toggleTrack(track.id)}
                    className={`rounded border p-2.5 text-left transition-colors ${
                      active
                        ? "border-zinc-950 bg-zinc-950 text-white"
                        : "border-zinc-200 bg-zinc-50 text-zinc-800 hover:border-zinc-400"
                    }`}
                  >
                    <div className="text-xs font-semibold">{track.label}</div>
                    <div
                      className={`mt-0.5 text-[10px] leading-snug ${
                        active ? "text-zinc-300" : "text-zinc-500"
                      }`}
                    >
                      {track.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="Ej. DBA PostgreSQL, Analista de Datos, Power BI, Full Stack, Soporte TI..."
                className="w-full rounded border border-zinc-300 py-2 pl-8 pr-3 text-xs focus:border-zinc-950 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-semibold text-zinc-500">
                Búsquedas rápidas:
              </span>
              {suggestedRoles.map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => {
                    setKeywords(role);
                    runSearch({ overrideMode: "keyword", overrideKeywords: role });
                  }}
                  className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-700 hover:border-zinc-400 hover:bg-zinc-100"
                >
                  {role}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Zones + Modality + Recency + CTA */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="mr-1 text-[11px] font-semibold text-zinc-600">Zonas:</span>
            {ZONE_OPTIONS.map((z) => {
              const active = selectedZones.includes(z.id);
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => toggleZone(z.id)}
                  className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "border-zinc-950 bg-zinc-950 text-white"
                      : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  <MapPin className="h-3 w-3" />
                  {z.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={modality}
              onChange={(e) =>
                setModality(
                  e.target.value as "auto" | "hibrido" | "presencial" | "remoto" | "hibrido_remoto"
                )
              }
              className="rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-800 focus:border-zinc-950 focus:outline-none"
            >
              <option value="auto">Modalidad: Según zona</option>
              <option value="hibrido">Solo Híbrido</option>
              <option value="hibrido_remoto">Híbrido o Remoto</option>
              <option value="presencial">Solo Presencial</option>
              <option value="remoto">Solo Remoto</option>
            </select>

            <select
              value={recency}
              onChange={(e) => setRecency(e.target.value as "24h" | "7d" | "30d")}
              className="rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-800 focus:border-zinc-950 focus:outline-none"
            >
              <option value="24h">Últimas 24h</option>
              <option value="7d">Última semana</option>
              <option value="30d">Último mes</option>
            </select>

            <button
              type="submit"
              disabled={loading || (searchMode === "keyword" && !keywords.trim())}
              className="inline-flex items-center gap-1.5 rounded bg-zinc-950 px-4 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:bg-zinc-400"
            >
              {loading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Explorando vacantes...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  {searchMode === "career_radar"
                    ? "Explorar para mi carrera"
                    : "Buscar vacantes"}
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div className="rounded border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
          {notice}
        </div>
      )}

      {/* Direct Pre-Filtered Portal Links */}
      {portalLinks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded border border-zinc-200 bg-white px-4 py-2.5 text-xs">
          <span className="font-semibold text-zinc-700">Portales filtrados:</span>
          {portalLinks.map((pl) => (
            <a
              key={pl.portal}
              href={pl.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-800 hover:border-zinc-900 hover:bg-white"
            >
              {pl.label}
              <ExternalLink className="h-3 w-3 text-zinc-500" />
            </a>
          ))}
        </div>
      )}

      {/* Result Track Filter Bar */}
      {!loading && availableResultTracks.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[11px] font-semibold text-zinc-500">Filtrar por rama:</span>
          <button
            type="button"
            onClick={() => setResultTrackFilter("all")}
            className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
              resultTrackFilter === "all"
                ? "border-zinc-950 bg-zinc-950 text-white"
                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
            }`}
          >
            Todas ({jobs.length})
          </button>
          {availableResultTracks.map((tr) => {
            const count = jobs.filter((j) => j.trackTag === tr).length;
            return (
              <button
                key={tr}
                type="button"
                onClick={() => setResultTrackFilter(tr)}
                className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
                  resultTrackFilter === tr
                    ? "border-zinc-950 bg-zinc-950 text-white"
                    : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
                }`}
              >
                {tr} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Results Grid */}
      {!hasSearched ? (
        <div className="rounded border border-dashed border-zinc-300 bg-white p-8 text-center">
          <Compass className="mx-auto mb-2 h-6 w-6 text-zinc-500" />
          <h3 className="text-sm font-semibold text-zinc-900">
            Explora vacantes en todas las ramas de Ingeniería en Computación
          </h3>
          <p className="mx-auto mt-1 max-w-lg text-xs text-zinc-600">
            Deja seleccionadas las ramas que te interesan (Datos / DBA / BI, Desarrollo Full Stack,
            Soporte TI, Automatización o Proyectos TI) y presiona{" "}
            <strong>Explorar para mi carrera</strong>.
          </p>
        </div>
      ) : loading ? (
        <div className="rounded border border-zinc-200 bg-white p-8 text-center text-xs text-zinc-600">
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-zinc-900" />
          Buscando vacantes reales en tus ramas de carrera y ordenando por afinidad...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {displayedJobs.map((job) => {
            const badgeStyle =
              job.fitLevel === "alta"
                ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                : job.fitLevel === "media"
                  ? "border-amber-300 bg-amber-50 text-amber-950"
                  : "border-zinc-200 bg-zinc-100 text-zinc-700";

            return (
              <article
                key={job.id}
                className="flex flex-col justify-between rounded border border-zinc-200 bg-white p-4 transition-colors hover:border-zinc-400"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold leading-snug text-zinc-950">
                      {job.title}
                    </h3>
                    {job.fitScore !== undefined && (
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badgeStyle}`}
                      >
                        {job.fitScore}% afinidad
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600">
                    <span className="inline-flex items-center gap-1 font-medium text-zinc-900">
                      <Building2 className="h-3.5 w-3.5 text-zinc-500" />
                      {job.company}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-zinc-400" />
                      {job.location}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                      <Clock className="h-3 w-3 text-zinc-400" />
                      {job.postedText}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {job.trackTag && (
                      <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-950">
                        {job.trackTag}
                      </span>
                    )}
                    <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700">
                      {job.zoneTag}
                    </span>
                    <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700">
                      {job.modalityLabel}
                    </span>
                  </div>

                  {job.fitReason && (
                    <p className="mt-2 text-[11px] leading-relaxed text-zinc-700">
                      {job.fitReason}
                    </p>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5">
                  <a
                    href={job.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-zinc-700 hover:text-zinc-950 hover:underline"
                  >
                    Ver vacante original
                    <ExternalLink className="h-3 w-3" />
                  </a>

                  <button
                    type="button"
                    onClick={() =>
                      onSelectForTailoring({
                        company: job.company,
                        roleTitle: job.title,
                        vacancyUrl: job.url,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded bg-zinc-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
                  >
                    Preparar CV (Fase 3)
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
