"use client";

import { Check, Compass, Table2 } from "lucide-react";

export type PhaseNumber = 1 | 2 | 3 | 4;
export type AppViewMode = "phases" | "discover" | "tracker";

interface TopStepperProps {
  currentPhase: PhaseNumber;
  activeView: AppViewMode;
  trackerCount: number;
  onSelectPhase: (phase: PhaseNumber) => void;
  onOpenDiscover: () => void;
  onOpenTracker: () => void;
  hasBaseProfile: boolean;
  isEnriched: boolean;
  hasActiveVacancy: boolean;
  hasGeneratedCv: boolean;
}

const STEPS: Array<{ num: PhaseNumber; title: string; subtitle: string }> = [
  { num: 1, title: "CV Base", subtitle: "Carga y extracción" },
  { num: 2, title: "Perfil Maestro", subtitle: "Entrevista y edición" },
  { num: 3, title: "Análisis de Vacante", subtitle: "Match y ajuste" },
  { num: 4, title: "CV y Postulación", subtitle: "Edición y PDF ATS" },
];

export function TopStepper({
  currentPhase,
  activeView,
  trackerCount,
  onSelectPhase,
  onOpenDiscover,
  onOpenTracker,
  hasBaseProfile,
  isEnriched,
  hasActiveVacancy,
  hasGeneratedCv,
}: TopStepperProps) {
  const isCompleted = (num: PhaseNumber) => {
    if (num === 1) return hasBaseProfile;
    if (num === 2) return isEnriched;
    if (num === 3) return hasActiveVacancy;
    if (num === 4) return hasGeneratedCv;
    return false;
  };

  const isDisabled = (num: PhaseNumber) => {
    if (num === 1) return false;
    if (num === 2 || num === 3) return !hasBaseProfile;
    if (num === 4) return !hasGeneratedCv;
    return false;
  };

  return (
    <header className="no-print sticky top-0 z-20 border-b border-zinc-200 bg-white">
      <div className="flex items-center justify-between px-5 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex h-7 w-7 items-center justify-center bg-zinc-950 text-xs font-bold tracking-tight text-white">
            CV
          </div>
          <div className="leading-tight">
            <h1 className="text-sm font-semibold tracking-tight text-zinc-950">CV Tailor</h1>
            <p className="text-[11px] text-zinc-500">Optimizador ATS de 1 página</p>
          </div>
        </div>

        <nav aria-label="Progreso de fases" className="flex items-center gap-1">
          {STEPS.map((step, idx) => {
            const active = activeView === "phases" && currentPhase === step.num;
            const done = isCompleted(step.num);
            const disabled = isDisabled(step.num);

            return (
              <div key={step.num} className="flex items-center">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectPhase(step.num)}
                  className={`flex items-center gap-2 rounded px-2.5 py-1.5 text-left transition-colors ${
                    active
                      ? "bg-zinc-950 text-white"
                      : disabled
                        ? "cursor-not-allowed text-zinc-300"
                        : "text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold ${
                      active
                        ? "border-white bg-white text-zinc-950"
                        : done
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : disabled
                            ? "border-zinc-200 text-zinc-300"
                            : "border-zinc-300 text-zinc-600"
                    }`}
                  >
                    {done && !active ? <Check className="h-3 w-3" /> : step.num}
                  </span>
                  <div className="hidden leading-tight sm:block">
                    <div className="text-xs font-medium">{step.title}</div>
                    <div
                      className={`text-[10px] ${
                        active ? "text-zinc-300" : disabled ? "text-zinc-300" : "text-zinc-500"
                      }`}
                    >
                      {step.subtitle}
                    </div>
                  </div>
                </button>
                {idx < STEPS.length - 1 && (
                  <div className="mx-1 h-px w-4 bg-zinc-200" aria-hidden="true" />
                )}
              </div>
            );
          })}

          <div className="mx-1.5 h-5 w-px bg-zinc-200" aria-hidden="true" />

          <button
            type="button"
            onClick={onOpenDiscover}
            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              activeView === "discover"
                ? "border-zinc-950 bg-zinc-950 text-white"
                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            <span>Explorar</span>
          </button>

          <button
            type="button"
            onClick={onOpenTracker}
            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              activeView === "tracker"
                ? "border-zinc-950 bg-zinc-950 text-white"
                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            <span>Seguimiento</span>
            <span
              className={`rounded px-1 py-0.5 text-[10px] font-semibold ${
                activeView === "tracker" ? "bg-zinc-800 text-zinc-100" : "bg-zinc-100 text-zinc-700"
              }`}
            >
              {trackerCount}
            </span>
          </button>
        </nav>
      </div>
    </header>
  );
}
