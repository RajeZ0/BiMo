"use client";

import { Briefcase, Compass, FileText, Plus, Table2, Trash2, User } from "lucide-react";
import { calculateProfileCompleteness, type MasterProfile } from "@/types/master-profile";
import type { VacancyHistoryItem } from "@/types/vacancy";
import type { AppViewMode } from "./TopStepper";

interface HistorySidebarProps {
  profile: MasterProfile | null;
  isEnriched: boolean;
  history: VacancyHistoryItem[];
  activeApplicationId: string | null;
  activeView: AppViewMode;
  onNewVacancy: () => void;
  onOpenDiscover: () => void;
  onOpenTracker: () => void;
  onSelectApplication: (id: string) => void;
  onDeleteApplication: (id: string) => void;
  onOpenMasterProfile: () => void;
}

export function HistorySidebar({
  profile,
  isEnriched,
  history,
  activeApplicationId,
  activeView,
  onNewVacancy,
  onOpenDiscover,
  onOpenTracker,
  onSelectApplication,
  onDeleteApplication,
  onOpenMasterProfile,
}: HistorySidebarProps) {
  const completeness = calculateProfileCompleteness(profile);

  return (
    <aside className="no-print flex w-64 shrink-0 flex-col border-r border-zinc-200 bg-white">
      {/* Master Profile Status Card */}
      <div className="border-b border-zinc-200 p-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Perfil Maestro
          </span>
          <span className="text-[11px] font-semibold text-zinc-900">{completeness}%</span>
        </div>

        <div className="mt-2 flex items-center gap-2.5">
          {profile?.basics.photo.url ? (
            <img
              src={profile.basics.photo.url}
              alt="Foto de perfil"
              className="h-9 w-9 shrink-0 rounded border border-zinc-200 object-cover"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-zinc-200 bg-zinc-100 text-zinc-500">
              <User className="h-4 w-4" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-zinc-950">
              {profile?.basics.fullName || "Sin perfil cargado"}
            </div>
            <div className="truncate text-[11px] text-zinc-500">
              {profile
                ? isEnriched
                  ? "Enriquecido y verificado"
                  : "Pendiente de enriquecer"
                : "Sube tu CV en Fase 1"}
            </div>
          </div>
        </div>

        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
          <div
            className="h-full bg-zinc-900 transition-all"
            style={{ width: `${completeness}%` }}
          />
        </div>

        {profile && (
          <button
            type="button"
            onClick={onOpenMasterProfile}
            className="mt-2.5 w-full rounded border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
          >
            Editar Perfil Maestro
          </button>
        )}
      </div>

      {/* Actions */}
      <div className="space-y-1.5 border-b border-zinc-200 p-3">
        <button
          type="button"
          disabled={!profile}
          onClick={onNewVacancy}
          className="flex w-full items-center justify-center gap-1.5 rounded bg-zinc-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-300"
        >
          <Plus className="h-3.5 w-3.5" />
          Nueva vacante
        </button>
        <button
          type="button"
          onClick={onOpenDiscover}
          className={`flex w-full items-center justify-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition-colors ${
            activeView === "discover"
              ? "border-zinc-950 bg-zinc-100 text-zinc-950"
              : "border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50"
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          Explorar vacantes
        </button>
        <button
          type="button"
          onClick={onOpenTracker}
          className={`flex w-full items-center justify-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition-colors ${
            activeView === "tracker"
              ? "border-zinc-950 bg-zinc-100 text-zinc-950"
              : "border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50"
          }`}
        >
          <Table2 className="h-3.5 w-3.5" />
          Tabla de seguimiento
        </button>
      </div>

      {/* Saved Vacancies History */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="flex items-center justify-between px-3 py-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Historial ({history.length})
          </span>
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-3">
          {history.length === 0 ? (
            <div className="rounded border border-dashed border-zinc-200 p-3 text-center text-xs text-zinc-500">
              <Briefcase className="mx-auto mb-1.5 h-4 w-4 text-zinc-400" />
              Aún no hay vacantes guardadas.
            </div>
          ) : (
            <ul className="space-y-1">
              {history.map((item) => {
                const isSelected = activeApplicationId === item.id;
                const scoreColor =
                  item.matchScore === null
                    ? "bg-zinc-100 text-zinc-600"
                    : item.matchScore >= 75
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : item.matchScore >= 55
                        ? "bg-amber-50 text-amber-800 border-amber-200"
                        : "bg-rose-50 text-rose-800 border-rose-200";

                return (
                  <li
                    key={item.id}
                    className={`group flex items-start justify-between rounded border px-2.5 py-2 transition-colors ${
                      isSelected
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-transparent bg-white hover:border-zinc-200 hover:bg-zinc-50"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectApplication(item.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <FileText
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isSelected ? "text-zinc-300" : "text-zinc-400"
                          }`}
                        />
                        <span className="truncate text-xs font-semibold">{item.company}</span>
                      </div>
                      <div
                        className={`mt-0.5 truncate text-[11px] ${
                          isSelected ? "text-zinc-300" : "text-zinc-600"
                        }`}
                      >
                        {item.roleTitle}
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        {item.matchScore !== null && (
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                              isSelected
                                ? "border-zinc-700 bg-zinc-800 text-zinc-100"
                                : scoreColor
                            }`}
                          >
                            {item.matchScore}% match
                          </span>
                        )}
                        <span
                          className={`text-[10px] ${
                            isSelected ? "text-zinc-300" : "text-zinc-500"
                          }`}
                        >
                          {item.gotInterview
                            ? "Entrevista"
                            : item.receivedResponse
                              ? "Con respuesta"
                              : item.applied
                                ? "Postulada"
                                : item.status === "generated"
                                  ? "CV listo"
                                  : "Analizada"}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      title="Eliminar del historial"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteApplication(item.id);
                      }}
                      className={`ml-1 rounded p-1 opacity-0 transition-opacity group-hover:opacity-100 ${
                        isSelected
                          ? "text-zinc-400 hover:bg-zinc-800 hover:text-white"
                          : "text-zinc-400 hover:bg-zinc-200 hover:text-zinc-900"
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}
