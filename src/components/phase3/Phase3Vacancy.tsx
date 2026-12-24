"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Globe,
  Loader2,
  Search,
  Sparkles,
} from "lucide-react";
import type {
  FitAnswer,
  InterviewPrepKit,
  VacancyAnalysis,
  VacancyChatMessage,
} from "@/types/vacancy";
import type { ApplicationGuide, PhotoLayout, TailoredCV } from "@/types/tailored-cv";
import type { MasterProfile } from "@/types/master-profile";
import { VacancyQA } from "@/components/shared/VacancyQA";

export interface ActiveVacancyState {
  id: string | null;
  company: string;
  roleTitle: string;
  vacancyUrl: string;
  vacancyDescription: string;
  analysis: VacancyAnalysis | null;
  fitAnswers: FitAnswer[];
  generatedCv: TailoredCV | null;
  applicationGuide: ApplicationGuide | null;
  chatHistory: VacancyChatMessage[];
  interviewPrep: InterviewPrepKit | null;
  includePhoto: boolean;
  photoSize: "sm" | "md" | "lg";
  photoLayout: PhotoLayout;
  layoutDensity: "standard" | "compact";
}

interface Phase3VacancyProps {
  vacancy: ActiveVacancyState;
  experienceCompanies: string[];
  onVacancyChange: (next: ActiveVacancyState) => void;
  onGenerated: (next: ActiveVacancyState) => void;
  onProfileSynced?: (profile: MasterProfile) => void;
  onHistoryRefresh: () => void;
}

export function Phase3Vacancy({
  vacancy,
  experienceCompanies,
  onVacancyChange,
  onGenerated,
  onProfileSynced,
  onHistoryRefresh,
}: Phase3VacancyProps) {
  const [scraping, setScraping] = useState(false);
  const [scrapeNotice, setScrapeNotice] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [targetLanguage, setTargetLanguage] = useState<"auto" | "es" | "en">("auto");
  const [confirmedSoftware, setConfirmedSoftware] = useState<string[]>([]);
  const [saveFactsToMaster, setSaveFactsToMaster] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleScrapeUrl = async () => {
    if (!vacancy.vacancyUrl.trim()) {
      setScrapeNotice("Ingresa la URL de la vacante para intentar extraer el texto.");
      return;
    }
    setScraping(true);
    setScrapeNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/vacancy/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: vacancy.vacancyUrl.trim() }),
      });
      const data = await res.json();
      if (data.ok && data.text) {
        onVacancyChange({
          ...vacancy,
          vacancyDescription: data.text,
          roleTitle: vacancy.roleTitle || data.suggestedTitle || "",
          company: vacancy.company || data.suggestedCompany || "",
        });
        setScrapeNotice("Descripción extraída correctamente. Revisa que esté completa antes de analizar.");
      } else {
        setScrapeNotice(
          data.reason ||
            "Esta página bloquea la extracción automática. Pega la descripción de la vacante manualmente abajo."
        );
      }
    } catch {
      setScrapeNotice(
        "No se pudo conectar con la URL. Pega la descripción de la vacante manualmente."
      );
    } finally {
      setScraping(false);
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vacancy.company.trim() || !vacancy.roleTitle.trim() || vacancy.vacancyDescription.trim().length < 40) {
      setError("Completa empresa, puesto y una descripción detallada de la vacante.");
      return;
    }

    setAnalyzing(true);
    setError(null);
    try {
      const res = await fetch("/api/vacancy/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: vacancy.id,
          company: vacancy.company.trim(),
          roleTitle: vacancy.roleTitle.trim(),
          vacancyUrl: vacancy.vacancyUrl.trim() || null,
          vacancyDescription: vacancy.vacancyDescription.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al analizar la vacante.");

      const analysis: VacancyAnalysis = data.analysis;
      const autoConfirmedSw = (analysis.requiredSoftware || [])
        .filter((s) => s.status === "confirmado")
        .map((s) => s.name);
      setConfirmedSoftware(autoConfirmedSw);

      const initialAnswers: FitAnswer[] = (analysis.fitQuestions || []).map((q) => ({
        questionId: q.id,
        requirement: q.requirement,
        question: q.question,
        hasExperience: q.questionType === "metric_mining" ? "si" : "no",
        appliedAt: q.targetExperienceCompany || "",
        details: "",
      }));

      onVacancyChange({
        ...vacancy,
        id: data.applicationId,
        analysis,
        fitAnswers: initialAnswers,
      });
      onHistoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al analizar la vacante.");
    } finally {
      setAnalyzing(false);
    }
  };

  const updateFitAnswer = (questionId: string, patch: Partial<FitAnswer>) => {
    const nextAnswers = vacancy.fitAnswers.map((a) =>
      a.questionId === questionId ? { ...a, ...patch } : a
    );
    onVacancyChange({ ...vacancy, fitAnswers: nextAnswers });
  };

  const toggleSoftware = (swName: string) => {
    setConfirmedSoftware((prev) =>
      prev.includes(swName) ? prev.filter((s) => s !== swName) : [...prev, swName]
    );
  };

  const handleGenerateCV = async () => {
    if (!vacancy.id) {
      setError("Primero analiza la vacante antes de generar el CV.");
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      const mergedSoftware = Array.from(
        new Set([
          ...(vacancy.analysis?.requiredSoftware || [])
            .filter((s) => s.status === "confirmado")
            .map((s) => s.name),
          ...confirmedSoftware,
        ])
      );

      const res = await fetch("/api/cv/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: vacancy.id,
          fitAnswers: vacancy.fitAnswers,
          confirmedSoftware: mergedSoftware,
          saveNewFactsToMaster: saveFactsToMaster,
          targetLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo generar el CV.");

      if (data.updatedProfile && onProfileSynced) {
        onProfileSynced(data.updatedProfile);
      }

      onGenerated({
        ...vacancy,
        generatedCv: data.cv,
        applicationGuide: data.guide,
        includePhoto: data.includePhoto ?? vacancy.includePhoto,
        photoSize: (data.photoSize as "sm" | "md" | "lg") || vacancy.photoSize,
        photoLayout: data.photoLayout || vacancy.photoLayout,
        layoutDensity: (data.layoutDensity as "standard" | "compact") || vacancy.layoutDensity,
      });
      onHistoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al generar el CV optimizado.");
    } finally {
      setGenerating(false);
    }
  };

  const analysis = vacancy.analysis;

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-5">
      <div className="border-b border-zinc-200 pb-3">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          Fase 3 de 4
        </span>
        <h2 className="text-lg font-semibold tracking-tight text-zinc-950">
          Análisis de Vacante y Preguntas de Ajuste
        </h2>
        <p className="text-xs text-zinc-600">
          Ingresa los datos de la vacante. Comparamos tu Perfil Maestro contra los requisitos ATS y
          confirmamos únicamente puntos poco claros sin inventar experiencia.
        </p>
      </div>

      {error && (
        <div className="rounded border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
          {error}
        </div>
      )}

      {/* Vacancy Input Form */}
      <form
        onSubmit={handleAnalyze}
        className="space-y-3 rounded border border-zinc-200 bg-white p-4"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-800">Empresa *</label>
            <input
              type="text"
              required
              value={vacancy.company}
              onChange={(e) => onVacancyChange({ ...vacancy, company: e.target.value })}
              placeholder="Ej. Pfizer, BBVA, Mercado Libre"
              className="w-full rounded border border-zinc-300 px-2.5 py-1.5 text-xs focus:border-zinc-950 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-800">Puesto *</label>
            <input
              type="text"
              required
              value={vacancy.roleTitle}
              onChange={(e) => onVacancyChange({ ...vacancy, roleTitle: e.target.value })}
              placeholder="Ej. Analista de Soporte de Aplicativos"
              className="w-full rounded border border-zinc-300 px-2.5 py-1.5 text-xs focus:border-zinc-950 focus:outline-none"
            />
          </div>
        </div>

        {/* URL with Scraper */}
        <div>
          <label className="mb-1 block text-xs font-semibold text-zinc-800">
            URL de la vacante (opcional — extracción automática con respaldo manual)
          </label>
          <div className="flex gap-2">
            <input
              type="url"
              value={vacancy.vacancyUrl}
              onChange={(e) => onVacancyChange({ ...vacancy, vacancyUrl: e.target.value })}
              placeholder="https://..."
              className="flex-1 rounded border border-zinc-300 px-2.5 py-1.5 text-xs focus:border-zinc-950 focus:outline-none"
            />
            <button
              type="button"
              disabled={scraping || !vacancy.vacancyUrl.trim()}
              onClick={handleScrapeUrl}
              className="inline-flex items-center gap-1.5 rounded border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-50"
            >
              {scraping ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Globe className="h-3.5 w-3.5" />
              )}
              Extraer texto
            </button>
          </div>
          {scrapeNotice && (
            <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-zinc-700">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              {scrapeNotice}
            </p>
          )}
        </div>

        {/* Vacancy Description */}
        <div>
          <label className="mb-1 block text-xs font-semibold text-zinc-800">
            Descripción completa de la vacante *
          </label>
          <textarea
            rows={7}
            required
            value={vacancy.vacancyDescription}
            onChange={(e) => onVacancyChange({ ...vacancy, vacancyDescription: e.target.value })}
            placeholder="Pega aquí los requisitos, responsabilidades y herramientas que solicita la vacante..."
            className="w-full rounded border border-zinc-300 p-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={analyzing}
            className="inline-flex items-center gap-2 rounded bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:bg-zinc-400"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Comparando con Perfil Maestro...
              </>
            ) : (
              <>
                <Search className="h-3.5 w-3.5" />
                {analysis ? "Re-analizar vacante" : "Analizar coincidencia ATS"}
              </>
            )}
          </button>
        </div>
      </form>

      {/* Analysis Results */}
      {analysis && (
        <div className="space-y-4">
          {/* Match Score + Breakdown */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="flex flex-col justify-between rounded border border-zinc-200 bg-white p-4">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Coincidencia ATS
                </span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-4xl font-bold tracking-tight text-zinc-950">
                    {analysis.matchScore}%
                  </span>
                  <span className="text-xs font-medium text-zinc-600">
                    {analysis.matchScore >= 75
                      ? "Alta afinidad"
                      : analysis.matchScore >= 55
                        ? "Afinidad media"
                        : "Brecha considerable"}
                  </span>
                </div>
              </div>
              <p className="mt-2 text-xs text-zinc-600">{analysis.summary}</p>
            </div>

            <div className="rounded border border-zinc-200 bg-white p-4 md:col-span-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Desglose de compatibilidad
              </span>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {[
                  { label: "Habilidades técnicas", val: analysis.scoreBreakdown.technicalSkills },
                  { label: "Relevancia de experiencia", val: analysis.scoreBreakdown.experienceRelevance },
                  { label: "Herramientas y stack", val: analysis.scoreBreakdown.toolsAndStack },
                  { label: "Educación e idiomas", val: analysis.scoreBreakdown.educationAndLanguages },
                ].map((metric) => (
                  <div key={metric.label}>
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-700">{metric.label}</span>
                      <span className="font-semibold text-zinc-950">{metric.val}%</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                      <div
                        className="h-full bg-zinc-900"
                        style={{ width: `${Math.min(100, Math.max(0, metric.val))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Keywords Matched vs Missing */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded border border-zinc-200 bg-white p-4">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-700">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                Palabras clave cubiertas ({analysis.matchedKeywords.length})
              </h3>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {analysis.matchedKeywords.map((kw, idx) => (
                  <span
                    key={`${kw.keyword}-${idx}`}
                    title={kw.evidence}
                    className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-950"
                  >
                    {kw.keyword}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded border border-zinc-200 bg-white p-4">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-700">
                <AlertCircle className="h-3.5 w-3.5 text-amber-700" />
                Palabras clave faltantes o poco claras ({analysis.missingKeywords.length})
              </h3>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {analysis.missingKeywords.map((kw, idx) => (
                  <span
                    key={`${kw.keyword}-${idx}`}
                    className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                      kw.importance === "alta"
                        ? "border-rose-200 bg-rose-50 text-rose-950"
                        : "border-amber-200 bg-amber-50 text-amber-950"
                    }`}
                  >
                    {kw.keyword}
                    {kw.importance === "alta" ? " (clave)" : ""}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Dedicated Required Software & Platforms Selector */}
          {analysis.requiredSoftware && analysis.requiredSoftware.length > 0 && (
            <div className="rounded border border-zinc-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-800">
                    Software y Plataformas solicitadas por la vacante (
                    {analysis.requiredSoftware.length})
                  </h3>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    Los filtros ATS buscan el nombre exacto del software. Los marcados en verde ya
                    están en tu perfil; haz clic en los demás{" "}
                    <strong>solo si realmente los manejas</strong> para incluirlos en tu CV y
                    Perfil Maestro.
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {analysis.requiredSoftware.map((sw, idx) => {
                  const isProfileConfirmed = sw.status === "confirmado";
                  const isUserConfirmed = confirmedSoftware.includes(sw.name);
                  const active = isProfileConfirmed || isUserConfirmed;

                  return (
                    <button
                      key={`${sw.name}-${idx}`}
                      type="button"
                      disabled={isProfileConfirmed}
                      onClick={() => toggleSoftware(sw.name)}
                      title={
                        isProfileConfirmed
                          ? sw.evidence || "Ya confirmado en tu Perfil Maestro"
                          : "Haz clic si manejas este software para incluirlo en el CV"
                      }
                      className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        isProfileConfirmed
                          ? "cursor-default border-emerald-300 bg-emerald-50 text-emerald-950"
                          : active
                            ? "border-zinc-950 bg-zinc-950 text-white"
                            : sw.importance === "obligatorio"
                              ? "border-rose-200 bg-rose-50 text-rose-950 hover:border-rose-400"
                              : "border-zinc-300 bg-zinc-50 text-zinc-800 hover:border-zinc-500"
                      }`}
                    >
                      <span>{active ? "✓" : "+"}</span>
                      <span>{sw.name}</span>
                      {sw.importance === "obligatorio" && !active && (
                        <span className="text-[9px] uppercase opacity-75">(clave)</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Surgical Bullet-Builder Questions (Knockout Keywords + Metric Mining) */}
          <div className="rounded border border-zinc-200 bg-white p-4">
            <div className="border-b border-zinc-200 pb-2.5">
              <h3 className="text-sm font-semibold text-zinc-950">
                Preguntas quirúrgicas para reforzar tus bullets ({analysis.fitQuestions.length})
              </h3>
              <p className="text-xs text-zinc-600">
                Tus respuestas concretas (métricas, entregables y dónde usaste cada keyword) se
                inyectan <strong>directamente en los bullets del CV</strong> y se guardan en tu
                Perfil Maestro. Si marcas &ldquo;No tengo experiencia&rdquo;, nunca se inventará.
              </p>
            </div>

            {analysis.fitQuestions.length === 0 ? (
              <p className="mt-3 text-xs text-zinc-600">
                Tu Perfil Maestro ya cubre con claridad todos los puntos relevantes de esta vacante.
                Puedes generar tu CV directamente.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {analysis.fitQuestions.map((q, idx) => {
                  const isMetric = q.questionType === "metric_mining";
                  const ans = vacancy.fitAnswers.find((a) => a.questionId === q.id) || {
                    questionId: q.id,
                    requirement: q.requirement,
                    question: q.question,
                    hasExperience: isMetric ? ("si" as const) : ("no" as const),
                    appliedAt: q.targetExperienceCompany || "",
                    details: "",
                  };

                  return (
                    <div
                      key={q.id}
                      className={`rounded border p-3 text-xs ${
                        isMetric
                          ? "border-indigo-200 bg-indigo-50/30"
                          : "border-zinc-200 bg-zinc-50/70"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            isMetric
                              ? "bg-indigo-900 text-white"
                              : "bg-zinc-900 text-white"
                          }`}
                        >
                          {isMetric ? "Minería de métrica / impacto" : "Keyword filtro ATS"}
                        </span>
                        {q.targetExperienceCompany && (
                          <span className="rounded border border-indigo-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-indigo-900">
                            Para bullet de {q.targetExperienceCompany}
                          </span>
                        )}
                        <span className="text-[11px] font-medium text-zinc-600">
                          Requisito: <strong className="text-zinc-900">{q.requirement}</strong>
                        </span>
                      </div>

                      <div className="mt-1.5">
                        <span className="font-semibold text-zinc-950">
                          {idx + 1}. {q.question}
                        </span>
                        <p className="mt-0.5 text-[11px] text-zinc-500">{q.whyItMatters}</p>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        {(isMetric
                          ? ([
                              { val: "si", label: "Tengo el dato / resultado" },
                              { val: "parcial", label: "Dato aproximado" },
                              { val: "no", label: "No cuento con esta métrica" },
                            ] as const)
                          : ([
                              { val: "si", label: "Sí tengo experiencia" },
                              { val: "parcial", label: "Experiencia parcial / académica" },
                              { val: "no", label: "No tengo experiencia" },
                            ] as const)
                        ).map((opt) => (
                          <label
                            key={opt.val}
                            className={`flex cursor-pointer items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium ${
                              ans.hasExperience === opt.val
                                ? "border-zinc-950 bg-zinc-950 text-white"
                                : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"
                            }`}
                          >
                            <input
                              type="radio"
                              name={`fit-${q.id}`}
                              checked={ans.hasExperience === opt.val}
                              onChange={() =>
                                updateFitAnswer(q.id, {
                                  hasExperience: opt.val,
                                  details: opt.val === "no" ? "" : ans.details,
                                })
                              }
                              className="sr-only"
                            />
                            {opt.label}
                          </label>
                        ))}

                        {ans.hasExperience !== "no" && (
                          <select
                            value={ans.appliedAt || q.targetExperienceCompany || ""}
                            onChange={(e) =>
                              updateFitAnswer(q.id, { appliedAt: e.target.value })
                            }
                            className="ml-auto rounded border border-zinc-300 bg-white px-2 py-1 text-[11px] text-zinc-800 focus:border-zinc-950 focus:outline-none"
                          >
                            <option value="">¿En qué puesto/proyecto aplicarlo?</option>
                            {Array.from(new Set(experienceCompanies)).map((comp, cIdx) => (
                              <option key={`${comp}-${cIdx}`} value={comp}>
                                {comp}
                              </option>
                            ))}
                            <option value="Proyecto académico / personal">
                              Proyecto académico / personal
                            </option>
                          </select>
                        )}
                      </div>

                      {ans.hasExperience !== "no" && (
                        <textarea
                          rows={2}
                          value={ans.details}
                          onChange={(e) => updateFitAnswer(q.id, { details: e.target.value })}
                          placeholder={q.placeholder}
                          className="mt-2 w-full rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-700">
                  <input
                    type="checkbox"
                    checked={saveFactsToMaster}
                    onChange={(e) => setSaveFactsToMaster(e.target.checked)}
                    className="accent-zinc-950"
                  />
                  Guardar experiencia confirmada en Perfil Maestro
                </label>

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="font-medium text-zinc-600">Idioma del CV:</span>
                  <div className="inline-flex rounded border border-zinc-300 bg-zinc-50 p-0.5 text-[11px]">
                    {(
                      [
                        { id: "auto", label: "Auto" },
                        { id: "es", label: "Español" },
                        { id: "en", label: "English" },
                      ] as const
                    ).map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => setTargetLanguage(lang.id)}
                        className={`rounded px-2 py-0.5 font-medium ${
                          targetLanguage === lang.id
                            ? "bg-zinc-950 text-white"
                            : "text-zinc-600 hover:text-zinc-950"
                        }`}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={generating}
                onClick={handleGenerateCV}
                className="inline-flex items-center gap-2 rounded bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:bg-zinc-400"
              >
                {generating ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Generando CV ATS y Guía...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Generar CV Optimizado (Fase 4)
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Interactive Q&A Assistant for this vacancy */}
          {vacancy.id && (
            <VacancyQA
              applicationId={vacancy.id}
              company={vacancy.company}
              roleTitle={vacancy.roleTitle}
              messages={vacancy.chatHistory}
              onMessagesChange={(msgs) => onVacancyChange({ ...vacancy, chatHistory: msgs })}
            />
          )}
        </div>
      )}
    </div>
  );
}
