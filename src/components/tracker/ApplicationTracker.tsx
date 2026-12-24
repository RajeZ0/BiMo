"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type { ApplicationOutcome, VacancyHistoryItem } from "@/types/vacancy";

interface ApplicationTrackerProps {
  items: VacancyHistoryItem[];
  onOpenApplication: (id: string) => void;
  onOpenInterviewPrep: (id: string) => void;
  onDeleteApplication: (id: string) => void;
  onNewVacancy: () => void;
  onItemUpdated: (id: string, patch: Partial<VacancyHistoryItem>) => void;
}

const OUTCOME_OPTIONS: Array<{ value: ApplicationOutcome; label: string; badgeClass: string }> = [
  { value: "pendiente", label: "Pendiente", badgeClass: "bg-zinc-100 text-zinc-700 border-zinc-200" },
  { value: "en_revision", label: "En revisión", badgeClass: "bg-sky-50 text-sky-900 border-sky-200" },
  { value: "entrevista", label: "Entrevista", badgeClass: "bg-indigo-50 text-indigo-900 border-indigo-200" },
  { value: "prueba_tecnica", label: "Prueba técnica", badgeClass: "bg-violet-50 text-violet-900 border-violet-200" },
  { value: "oferta", label: "Oferta", badgeClass: "bg-emerald-50 text-emerald-900 border-emerald-200" },
  { value: "rechazada", label: "Rechazada", badgeClass: "bg-rose-50 text-rose-900 border-rose-200" },
  { value: "sin_respuesta", label: "Sin respuesta", badgeClass: "bg-amber-50 text-amber-900 border-amber-200" },
];

type FilterTab = "all" | "to_apply" | "applied" | "responded" | "interview" | "rejected";

function formatShortDate(iso: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toISOString().slice(0, 10);
  } catch {
    return "";
  }
}

export function ApplicationTracker({
  items,
  onOpenApplication,
  onOpenInterviewPrep,
  onDeleteApplication,
  onNewVacancy,
  onItemUpdated,
}: ApplicationTrackerProps) {
  const [filter, setFilter] = useState<FilterTab>("all");
  const [query, setQuery] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [localDrafts, setLocalDrafts] = useState<
    Record<string, { interviewStage?: string; trackingNotes?: string }>
  >({});

  const stats = useMemo(() => {
    const total = items.length;
    const applied = items.filter((i) => i.applied).length;
    const responded = items.filter((i) => i.receivedResponse).length;
    const interviews = items.filter((i) => i.gotInterview).length;
    const offers = items.filter((i) => i.applicationOutcome === "oferta").length;
    const responseRate = applied > 0 ? Math.round((responded / applied) * 100) : 0;
    const interviewRate = applied > 0 ? Math.round((interviews / applied) * 100) : 0;
    return { total, applied, responded, interviews, offers, responseRate, interviewRate };
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (q) {
        const hay = `${item.company} ${item.roleTitle} ${item.trackingNotes || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filter === "to_apply") return !item.applied;
      if (filter === "applied") return item.applied;
      if (filter === "responded") return item.receivedResponse;
      if (filter === "interview") return item.gotInterview;
      if (filter === "rejected") return item.applicationOutcome === "rechazada";
      return true;
    });
  }, [items, filter, query]);

  const patchTracker = async (id: string, patch: Partial<VacancyHistoryItem>) => {
    onItemUpdated(id, patch);
    setSavingId(id);
    try {
      await fetch(`/api/history/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
    } finally {
      setTimeout(() => setSavingId((cur) => (cur === id ? null : cur)), 500);
    }
  };

  const handleToggleApplied = (item: VacancyHistoryItem) => {
    const nextApplied = !item.applied;
    const patch: Partial<VacancyHistoryItem> = {
      applied: nextApplied,
      appliedAt: nextApplied ? item.appliedAt || new Date().toISOString() : null,
    };
    if (nextApplied && item.applicationOutcome === "pendiente") {
      patch.applicationOutcome = "en_revision";
    }
    if (!nextApplied) {
      patch.receivedResponse = false;
      patch.gotInterview = false;
      patch.applicationOutcome = "pendiente";
    }
    patchTracker(item.id, patch);
  };

  const handleToggleResponse = (item: VacancyHistoryItem) => {
    const nextResp = !item.receivedResponse;
    const patch: Partial<VacancyHistoryItem> = {
      receivedResponse: nextResp,
    };
    if (nextResp && !item.applied) {
      patch.applied = true;
      patch.appliedAt = new Date().toISOString();
    }
    if (!nextResp) {
      patch.gotInterview = false;
    }
    patchTracker(item.id, patch);
  };

  const handleToggleInterview = (item: VacancyHistoryItem) => {
    const nextInterview = !item.gotInterview;
    const patch: Partial<VacancyHistoryItem> = {
      gotInterview: nextInterview,
    };
    if (nextInterview) {
      if (!item.applied) {
        patch.applied = true;
        patch.appliedAt = new Date().toISOString();
      }
      patch.receivedResponse = true;
      if (
        item.applicationOutcome === "pendiente" ||
        item.applicationOutcome === "en_revision" ||
        item.applicationOutcome === "sin_respuesta"
      ) {
        patch.applicationOutcome = "entrevista";
      }
    }
    patchTracker(item.id, patch);
  };

  const handleExportCsv = () => {
    const headers = [
      "Empresa",
      "Puesto",
      "Match %",
      "Te postulaste",
      "Fecha postulacion",
      "Recibiste respuesta",
      "Tuviste entrevista",
      "Etapa/Fecha entrevista",
      "Estado",
      "Notas",
      "URL",
    ];

    const escapeCsv = (val: string) => `"${(val || "").replace(/"/g, '""')}"`;

    const rows = items.map((item) => [
      escapeCsv(item.company),
      escapeCsv(item.roleTitle),
      item.matchScore !== null ? String(item.matchScore) : "",
      item.applied ? "Si" : "No",
      formatShortDate(item.appliedAt),
      item.receivedResponse ? "Si" : "No",
      item.gotInterview ? "Si" : "No",
      escapeCsv(item.interviewStage || ""),
      escapeCsv(
        OUTCOME_OPTIONS.find((o) => o.value === item.applicationOutcome)?.label ||
          item.applicationOutcome
      ),
      escapeCsv(item.trackingNotes || ""),
      escapeCsv(item.vacancyUrl || ""),
    ]);

    const csvContent =
      "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Seguimiento_Postulaciones_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-zinc-200 pb-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Control de Postulaciones
          </span>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-950">
            Tabla de Seguimiento de Vacantes
          </h2>
          <p className="text-xs text-zinc-600">
            Registra si ya te postulaste, si recibiste respuesta, si pasaste a entrevista y tus
            notas de cada proceso. Todo se guarda automáticamente.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={onNewVacancy}
            className="inline-flex items-center gap-1.5 rounded bg-zinc-950 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Nueva vacante
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded border border-zinc-200 bg-white p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Vacantes
          </div>
          <div className="mt-1 text-2xl font-bold text-zinc-950">{stats.total}</div>
        </div>
        <div className="rounded border border-zinc-200 bg-white p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Postuladas
          </div>
          <div className="mt-1 text-2xl font-bold text-zinc-950">{stats.applied}</div>
        </div>
        <div className="rounded border border-zinc-200 bg-white p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Con respuesta
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-zinc-950">{stats.responded}</span>
            <span className="text-[11px] text-zinc-500">({stats.responseRate}%)</span>
          </div>
        </div>
        <div className="rounded border border-zinc-200 bg-white p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Entrevistas
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-zinc-950">{stats.interviews}</span>
            <span className="text-[11px] text-zinc-500">({stats.interviewRate}%)</span>
          </div>
        </div>
        <div className="rounded border border-zinc-200 bg-white p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Ofertas
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">{stats.offers}</div>
        </div>
      </div>

      {/* Filters + Search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: "all", label: `Todas (${items.length})` },
              { id: "to_apply", label: `Por postular (${items.length - stats.applied})` },
              { id: "applied", label: `Postuladas (${stats.applied})` },
              { id: "responded", label: `Con respuesta (${stats.responded})` },
              { id: "interview", label: `Entrevista (${stats.interviews})` },
              { id: "rejected", label: "Rechazadas" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                filter === tab.id
                  ? "border-zinc-950 bg-zinc-950 text-white"
                  : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar empresa o puesto..."
            className="w-56 rounded border border-zinc-300 bg-white py-1.5 pl-8 pr-2.5 text-xs focus:border-zinc-950 focus:outline-none"
          />
        </div>
      </div>

      {/* Interactive Table */}
      <div className="overflow-x-auto rounded border border-zinc-200 bg-white">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500">
            No hay vacantes que coincidan con este filtro.
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-600">
                <th className="px-3 py-2.5">Empresa / Puesto</th>
                <th className="px-2.5 py-2.5 text-center">Match</th>
                <th className="px-2.5 py-2.5 text-center">¿Te postulaste?</th>
                <th className="px-2.5 py-2.5 text-center">¿Recibiste respuesta?</th>
                <th className="px-2.5 py-2.5">¿Entrevista?</th>
                <th className="px-2.5 py-2.5">Estado</th>
                <th className="px-2.5 py-2.5">Notas / Seguimiento</th>
                <th className="px-2.5 py-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {filtered.map((item) => {
                const draft = localDrafts[item.id] || {};
                const interviewVal =
                  draft.interviewStage !== undefined
                    ? draft.interviewStage
                    : item.interviewStage || "";
                const notesVal =
                  draft.trackingNotes !== undefined
                    ? draft.trackingNotes
                    : item.trackingNotes || "";

                const outcomeMeta =
                  OUTCOME_OPTIONS.find((o) => o.value === item.applicationOutcome) ||
                  OUTCOME_OPTIONS[0];

                return (
                  <tr key={item.id} className="align-top hover:bg-zinc-50/70">
                    {/* Company & Role */}
                    <td className="min-w-[180px] px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenApplication(item.id)}
                          className="font-semibold text-zinc-950 hover:underline"
                        >
                          {item.company}
                        </button>
                        {item.vacancyUrl && (
                          <a
                            href={item.vacancyUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="Abrir enlace de la vacante"
                            className="text-zinc-400 hover:text-zinc-900"
                          >
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-600">{item.roleTitle}</div>
                      {savingId === item.id && (
                        <span className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] text-emerald-700">
                          <Check className="h-2.5 w-2.5" /> Guardado
                        </span>
                      )}
                    </td>

                    {/* Match % */}
                    <td className="px-2.5 py-2.5 text-center">
                      {item.matchScore !== null ? (
                        <span className="inline-block rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-900">
                          {item.matchScore}%
                        </span>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </td>

                    {/* Applied Toggle + Date */}
                    <td className="px-2.5 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleApplied(item)}
                        className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          item.applied
                            ? "border-zinc-950 bg-zinc-950 text-white"
                            : "border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-100"
                        }`}
                      >
                        {item.applied ? "Sí" : "No"}
                      </button>
                      {item.applied && (
                        <input
                          type="date"
                          value={formatShortDate(item.appliedAt)}
                          onChange={(e) =>
                            patchTracker(item.id, {
                              appliedAt: e.target.value
                                ? new Date(`${e.target.value}T12:00:00`).toISOString()
                                : null,
                            })
                          }
                          className="mt-1 block w-full rounded border border-zinc-200 px-1 py-0.5 text-[10px] text-zinc-600"
                        />
                      )}
                    </td>

                    {/* Response Toggle */}
                    <td className="px-2.5 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleResponse(item)}
                        className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          item.receivedResponse
                            ? "border-emerald-700 bg-emerald-700 text-white"
                            : "border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-100"
                        }`}
                      >
                        {item.receivedResponse ? "Sí" : "No"}
                      </button>
                    </td>

                    {/* Interview Toggle + Stage/Date */}
                    <td className="min-w-[145px] px-2.5 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleInterview(item)}
                          className={`shrink-0 rounded border px-2 py-1 text-[11px] font-semibold transition-colors ${
                            item.gotInterview
                              ? "border-indigo-700 bg-indigo-700 text-white"
                              : "border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-100"
                          }`}
                        >
                          {item.gotInterview ? "Sí" : "No"}
                        </button>
                        {item.gotInterview && (
                          <input
                            type="text"
                            value={interviewVal}
                            onChange={(e) =>
                              setLocalDrafts((prev) => ({
                                ...prev,
                                [item.id]: { ...prev[item.id], interviewStage: e.target.value },
                              }))
                            }
                            onBlur={() => {
                              if (interviewVal !== (item.interviewStage || "")) {
                                patchTracker(item.id, {
                                  interviewStage: interviewVal.trim() || null,
                                });
                              }
                            }}
                            placeholder="Ej. 18 dic · RRHH"
                            className="w-full min-w-[96px] rounded border border-zinc-300 px-1.5 py-1 text-[11px] focus:border-zinc-950 focus:outline-none"
                          />
                        )}
                      </div>
                    </td>

                    {/* Outcome Dropdown */}
                    <td className="px-2.5 py-2.5">
                      <select
                        value={item.applicationOutcome}
                        onChange={(e) =>
                          patchTracker(item.id, {
                            applicationOutcome: e.target.value as ApplicationOutcome,
                          })
                        }
                        className={`rounded border px-2 py-1 text-[11px] font-medium focus:outline-none ${outcomeMeta.badgeClass}`}
                      >
                        {OUTCOME_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value} className="bg-white text-zinc-900">
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>

                    {/* Notes */}
                    <td className="min-w-[170px] px-2.5 py-2.5">
                      <input
                        type="text"
                        value={notesVal}
                        onChange={(e) =>
                          setLocalDrafts((prev) => ({
                            ...prev,
                            [item.id]: { ...prev[item.id], trackingNotes: e.target.value },
                          }))
                        }
                        onBlur={() => {
                          if (notesVal !== (item.trackingNotes || "")) {
                            patchTracker(item.id, {
                              trackingNotes: notesVal.trim() || null,
                            });
                          }
                        }}
                        placeholder="Salario, contacto, feedback..."
                        className="w-full rounded border border-zinc-200 bg-transparent px-1.5 py-1 text-[11px] text-zinc-800 placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* Actions */}
                    <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenInterviewPrep(item.id)}
                        title="Preparar estudio, palabras clave y guion de entrevista"
                        className={`mr-1 inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                          item.gotInterview
                            ? "border-indigo-700 bg-indigo-700 text-white hover:bg-indigo-800"
                            : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
                        }`}
                      >
                        <GraduationCap className="h-3 w-3" />
                        Preparar
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenApplication(item.id)}
                        title="Abrir CV y análisis"
                        className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-800 hover:bg-zinc-100"
                      >
                        <FileText className="h-3 w-3" />
                        CV
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteApplication(item.id)}
                        title="Eliminar vacante"
                        className="ml-1 inline-flex rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
