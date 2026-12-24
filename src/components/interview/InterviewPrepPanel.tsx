"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Briefcase,
  Building2,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  GraduationCap,
  HelpCircle,
  Layers,
  Loader2,
  Mic,
  Sparkles,
  Square,
  Tag,
  Terminal,
} from "lucide-react";
import type {
  InterviewPrepKit,
  InterviewStageType,
  StudyTopicItem,
  VacancyChatMessage,
} from "@/types/vacancy";
import { buildVerifiedStudyLinks } from "@/lib/study/verifiedResources";
import { VacancyQA } from "@/components/shared/VacancyQA";

interface InterviewPrepPanelProps {
  applicationId: string;
  company: string;
  roleTitle: string;
  prepKit: InterviewPrepKit | null;
  chatMessages: VacancyChatMessage[];
  onPrepKitChange: (kit: InterviewPrepKit) => void;
  onChatMessagesChange: (messages: VacancyChatMessage[]) => void;
  onBackToCv: () => void;
}

const STAGE_OPTIONS: Array<{ id: InterviewStageType; label: string; desc: string }> = [
  { id: "pre_entrevista", label: "Pre-entrevista (RRHH)", desc: "Filtro 15–20 min" },
  { id: "primera_entrevista", label: "1ª Entrevista (Líder)", desc: "Historias STAR y encaje" },
  { id: "tecnica", label: "Entrevista Técnica", desc: "Fundamentos y escenarios" },
  { id: "ingles", label: "Entrevista en Inglés", desc: "Guion y vocabulario EN" },
];

const PHASE_META: Record<
  NonNullable<StudyTopicItem["studyPhase"]>,
  { label: string; cls: string }
> = {
  brecha_critica: {
    label: "Brecha crítica",
    cls: "border-rose-200 bg-rose-50 text-rose-900",
  },
  defensa_cv: {
    label: "Defensa de tu CV",
    cls: "border-indigo-200 bg-indigo-50 text-indigo-900",
  },
  refuerzo_tecnico: {
    label: "Refuerzo técnico",
    cls: "border-zinc-300 bg-zinc-100 text-zinc-800",
  },
};

export function InterviewPrepPanel({
  applicationId,
  company,
  roleTitle,
  prepKit,
  chatMessages,
  onPrepKitChange,
  onChatMessagesChange,
  onBackToCv,
}: InterviewPrepPanelProps) {
  const [stage, setStage] = useState<InterviewStageType>(
    prepKit?.stage || "pre_entrevista"
  );
  const [language, setLanguage] = useState<"es" | "en">(prepKit?.language || "es");
  const [loading, setLoading] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingDossierKey, setDownloadingDossierKey] = useState<string | null>(null);
  const [presentationLoading, setPresentationLoading] = useState(false);
  const [downloadingPresentationPdf, setDownloadingPresentationPdf] = useState(false);
  const [showPresentationDetails, setShowPresentationDetails] = useState(true);
  const [batchDeepProgress, setBatchDeepProgress] = useState<{
    current: number;
    total: number;
    topicName: string;
  } | null>(null);
  const [deepLoadingId, setDeepLoadingId] = useState<string | null>(null);
  const [storySavingId, setStorySavingId] = useState<string | null>(null);
  const [storyDrafts, setStoryDrafts] = useState<Record<string, Record<string, string>>>({});
  const [expandedDeepIds, setExpandedDeepIds] = useState<Record<string, boolean>>({});
  const [revealedFlashcards, setRevealedFlashcards] = useState<Record<string, boolean>>({});
  const [phaseFilter, setPhaseFilter] = useState<
    "all" | "defensa_cv" | "brecha_critica" | "refuerzo_tecnico"
  >("all");
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleGenerate = async (
    overrideStage?: InterviewStageType,
    overrideLang?: "es" | "en"
  ) => {
    const targetStage = overrideStage ?? stage;
    const targetLang = targetStage === "ingles" ? "en" : (overrideLang ?? language);

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/vacancy/interview-prep", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId,
          stage: targetStage,
          language: targetLang,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo generar la preparación.");
      onPrepKitChange(data.interviewPrep);
      setPhaseFilter("all");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al generar la guía de entrevista."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDeepDiveTopic = async (topicId: string) => {
    setDeepLoadingId(topicId);
    setError(null);
    try {
      const res = await fetch("/api/vacancy/study-deep-dive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId, topicId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo profundizar este tema.");
      onPrepKitChange(data.interviewPrep);
      setExpandedDeepIds((prev) => ({ ...prev, [topicId]: true }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al generar el módulo de estudio.");
    } finally {
      setDeepLoadingId(null);
    }
  };

  const handleBuildCvStory = async (topic: StudyTopicItem) => {
    const questions = topic.deepDive?.cvClarifyingQuestions || [];
    const draftForTopic = storyDrafts[topic.id] || {};
    const answers = questions.map((q) => ({
      id: q.id,
      question: q.question,
      answer: (draftForTopic[q.id] ?? q.userAnswer ?? "").trim(),
    }));

    if (answers.every((a) => !a.answer)) {
      setError("Responde al menos una pregunta rápida para construir tu explicación real.");
      return;
    }

    setStorySavingId(topic.id);
    setError(null);
    try {
      const res = await fetch("/api/vacancy/study-cv-story", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId,
          topicId: topic.id,
          answers,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo actualizar la explicación.");
      onPrepKitChange(data.interviewPrep);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al personalizar la explicación.");
    } finally {
      setStorySavingId(null);
    }
  };

  const handleDownloadStudyPdf = async (options?: {
    mode?: "full" | "flashcards_dossier" | "presentation_guide";
    topicId?: string;
    kitOverride?: InterviewPrepKit;
  }) => {
    const activeKit = options?.kitOverride ?? prepKit;
    if (!activeKit) return;

    const mode = options?.mode ?? "full";
    const topicId = options?.topicId;
    const isDossier = mode === "flashcards_dossier";
    const isPresentation = mode === "presentation_guide";
    const dossierKey = topicId || "all";

    if (isDossier) {
      setDownloadingDossierKey(dossierKey);
    } else if (isPresentation) {
      setDownloadingPresentationPdf(true);
    } else {
      setDownloadingPdf(true);
    }
    setError(null);
    try {
      const res = await fetch("/api/vacancy/interview-prep/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId,
          company,
          roleTitle,
          prepKit: activeKit,
          mode,
          topicId,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "No se pudo generar el PDF de estudio.");
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const prefix = isDossier
        ? topicId
          ? "Tema_CV_Caso_Flashcards"
          : "CV_Casos_y_Flashcards"
        : isPresentation
          ? "Guia_Presentacion_y_Guion"
          : "Guia_Estudio";
      const safeName = `${prefix}_${company}_${roleTitle}`
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9 _-]/g, "")
        .replace(/\s+/g, "_")
        .slice(0, 95);

      const link = document.createElement("a");
      link.href = url;
      link.download = `${safeName || prefix}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al descargar el PDF de estudio.");
    } finally {
      if (isDossier) {
        setDownloadingDossierKey(null);
      } else if (isPresentation) {
        setDownloadingPresentationPdf(false);
      } else {
        setDownloadingPdf(false);
      }
    }
  };

  const handleGeneratePresentationGuide = async (downloadAfter: boolean) => {
    if (!prepKit) return;
    setPresentationLoading(true);
    setError(null);
    let updatedKit = prepKit;
    try {
      const res = await fetch("/api/vacancy/presentation-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo generar la guía de presentación.");
      }
      updatedKit = data.interviewPrep as InterviewPrepKit;
      onPrepKitChange(updatedKit);
      setShowPresentationDetails(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al generar la guía de presentación."
      );
      setPresentationLoading(false);
      return;
    } finally {
      setPresentationLoading(false);
    }

    if (downloadAfter) {
      await handleDownloadStudyPdf({
        mode: "presentation_guide",
        kitOverride: updatedKit,
      });
    }
  };

  const handleCompleteAllAndDownloadDossier = async (downloadAfter: boolean) => {
    if (!prepKit) return;
    const pendingTopics = prepKit.studyTopics.filter((t) => !t.deepDive);
    let latestKit = prepKit;

    if (pendingTopics.length > 0) {
      setError(null);
      try {
        for (let i = 0; i < pendingTopics.length; i += 1) {
          const item = pendingTopics[i];
          setBatchDeepProgress({
            current: i + 1,
            total: pendingTopics.length,
            topicName: item.topic,
          });
          const res = await fetch("/api/vacancy/study-deep-dive", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ applicationId, topicId: item.id }),
          });
          const data = await res.json();
          if (!res.ok) {
            throw new Error(
              data.error || `No se pudo profundizar el tema "${item.topic}".`
            );
          }
          latestKit = data.interviewPrep as InterviewPrepKit;
          onPrepKitChange(latestKit);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Error al generar los temas faltantes. Intenta de nuevo."
        );
        setBatchDeepProgress(null);
        return;
      } finally {
        setBatchDeepProgress(null);
      }
    }

    if (downloadAfter) {
      await handleDownloadStudyPdf({
        mode: "flashcards_dossier",
        kitOverride: latestKit,
      });
    }
  };

  const handleToggleStudyTopic = async (topicId: string) => {
    if (!prepKit) return;
    const updatedKit: InterviewPrepKit = {
      ...prepKit,
      studyTopics: prepKit.studyTopics.map((t) =>
        t.id === topicId ? { ...t, checked: !t.checked } : t
      ),
    };
    onPrepKitChange(updatedKit);

    try {
      await fetch(`/api/history/${applicationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interviewPrep: updatedKit }),
      });
    } catch {
      // non-blocking
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const totalTopics = prepKit?.studyTopics.length || 0;
  const doneTopics = prepKit?.studyTopics.filter((t) => t.checked).length || 0;
  const studyPct = totalTopics > 0 ? Math.round((doneTopics / totalTopics) * 100) : 0;
  const deepReadyTopics = (prepKit?.studyTopics || []).filter((t) => Boolean(t.deepDive));
  const pendingDeepCount = totalTopics - deepReadyTopics.length;
  const totalFlashcardsCount = deepReadyTopics.reduce(
    (sum, t) => sum + (t.deepDive?.quickFlashcards?.length || 0),
    0
  );

  const visibleTopics = (prepKit?.studyTopics || []).filter((t) => {
    if (phaseFilter === "all") return true;
    return t.studyPhase === phaseFilter;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-5">
      {/* Top Header & Stage Controls */}
      <div className="rounded border border-zinc-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={onBackToCv}
              className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-zinc-600 hover:text-zinc-950"
            >
              <ArrowLeft className="h-3 w-3" />
              Volver al CV de esta vacante
            </button>
            <div className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-zinc-900" />
              <h2 className="text-lg font-semibold tracking-tight text-zinc-950">
                Preparación de Entrevista — {company}
              </h2>
            </div>
            <p className="text-xs text-zinc-600">
              Puesto: <strong>{roleTitle}</strong> · Metodología de estudio cruzando la vacante con
              el CV exacto que enviaste.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Language ES / EN */}
            <div className="inline-flex rounded border border-zinc-200 bg-zinc-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setLanguage("es")}
                className={`rounded px-2 py-1 text-[11px] font-medium ${
                  language === "es" && stage !== "ingles"
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                ES
              </button>
              <button
                type="button"
                onClick={() => setLanguage("en")}
                className={`rounded px-2 py-1 text-[11px] font-medium ${
                  language === "en" || stage === "ingles"
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                EN
              </button>
            </div>

            {prepKit && (
              <>
                <button
                  type="button"
                  disabled={presentationLoading || downloadingPresentationPdf}
                  onClick={() =>
                    prepKit.presentationGuide
                      ? handleDownloadStudyPdf({ mode: "presentation_guide" })
                      : handleGeneratePresentationGuide(true)
                  }
                  className="inline-flex items-center gap-1.5 rounded border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-950 hover:bg-indigo-100 disabled:opacity-50"
                >
                  {presentationLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Armando guion...
                    </>
                  ) : downloadingPresentationPdf ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Generando PDF...
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5" />
                      PDF Presentación (Para decir)
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={() => handleDownloadStudyPdf({ mode: "full" })}
                  className="inline-flex items-center gap-1.5 rounded border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-900 hover:bg-zinc-50 disabled:opacity-50"
                >
                  {downloadingPdf ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Generando PDF...
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5" />
                      Descargar Guía (PDF)
                    </>
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={() => handleGenerate()}
              className="inline-flex items-center gap-1.5 rounded bg-zinc-950 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:bg-zinc-400"
            >
              {loading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Preparando guía...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  {prepKit ? "Regenerar para esta etapa" : "Generar guía de estudio"}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Stage Selector */}
        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-zinc-100 pt-3 sm:grid-cols-4">
          {STAGE_OPTIONS.map((opt) => {
            const active = stage === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setStage(opt.id);
                  if (opt.id === "ingles") setLanguage("en");
                }}
                className={`rounded border px-3 py-2 text-left transition-colors ${
                  active
                    ? "border-zinc-950 bg-zinc-950 text-white"
                    : "border-zinc-200 bg-zinc-50 text-zinc-800 hover:border-zinc-400"
                }`}
              >
                <div className="text-xs font-semibold">{opt.label}</div>
                <div className={`text-[10px] ${active ? "text-zinc-300" : "text-zinc-500"}`}>
                  {opt.desc}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
          {error}
        </div>
      )}

      {/* Empty state before generation */}
      {!prepKit && !loading && (
        <div className="rounded border border-dashed border-zinc-300 bg-white p-8 text-center">
          <GraduationCap className="mx-auto mb-2 h-7 w-7 text-zinc-600" />
          <h3 className="text-sm font-semibold text-zinc-950">
            Genera tu plan de estudio y manual PDF para {company}
          </h3>
          <p className="mx-auto mt-1 max-w-xl text-xs text-zinc-600">
            Cruza cada requisito de la vacante contra tu CV enviado para darte una metodología de
            estudio en 4 pasos, conceptos precisos, ejemplos técnicos, enlaces oficiales verificados,
            módulos profundos con flashcards y descarga directa en PDF.
          </p>
          <button
            type="button"
            onClick={() => handleGenerate()}
            className="mt-4 inline-flex items-center gap-1.5 rounded bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Generar guía de estudio
          </button>
        </div>
      )}

      {loading && (
        <div className="rounded border border-zinc-200 bg-white p-10 text-center text-xs text-zinc-600">
          <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin text-zinc-900" />
          Cruzando los requisitos de <strong>{company}</strong> con tu CV para estructurar tu
          metodología y temario de estudio...
        </div>
      )}

      {/* Loaded Interview Prep Kit */}
      {prepKit && !loading && (
        <div className="space-y-4">
          {/* 1. Pitch 60s + Study Progress */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <section className="rounded border border-zinc-200 bg-white p-4 lg:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-800">
                  Tu Pitch de 60 segundos (&ldquo;Cuéntame sobre ti&rdquo;)
                </h3>
                <button
                  type="button"
                  onClick={() => copyText("pitch", prepKit.pitch60s)}
                  className="inline-flex items-center gap-1 rounded border border-zinc-300 px-2 py-0.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  {copiedKey === "pitch" ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-700" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copiar
                    </>
                  )}
                </button>
              </div>
              <p className="mt-2 whitespace-pre-wrap rounded border border-zinc-200 bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-900">
                {prepKit.pitch60s}
              </p>
            </section>

            <section className="flex flex-col justify-between rounded border border-zinc-200 bg-white p-4">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-800">
                  Avance de estudio
                </h3>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-zinc-950">{studyPct}%</span>
                  <span className="text-xs text-zinc-600">
                    ({doneTopics} de {totalTopics} temas)
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                  <div
                    className="h-full bg-zinc-950 transition-all"
                    style={{ width: `${studyPct}%` }}
                  />
                </div>
              </div>
              <p className="mt-3 text-[11px] text-zinc-500">
                Etapa:{" "}
                <strong className="text-zinc-800">
                  {STAGE_OPTIONS.find((s) => s.id === prepKit.stage)?.label || prepKit.stage}
                </strong>{" "}
                ({prepKit.language.toUpperCase()}). Puedes profundizar cualquier tema y descargarlo
                todo en PDF.
              </p>
            </section>
          </div>

          {/* 1.25 Presentation Guide & Spoken Interview Script (Separate PDF ready to say aloud) */}
          <section className="rounded border border-indigo-200 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-indigo-900" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-950">
                    Guía de Presentación para {company} (Solo listo para decir — PDF separado)
                  </h3>
                </div>
                <p className="mt-0.5 text-[11px] text-zinc-600">
                  Incluye cómo presentarte en 1ª persona, datos clave de {company}, información más
                  valiosa de ti, preguntas que te harán sobre tu perfil y frase de cierre. No borra
                  tus flashcards ni temas ya profundizados.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {prepKit.presentationGuide ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowPresentationDetails((v) => !v)}
                      className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      {showPresentationDetails ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          Ocultar
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          Ver guion completo
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={presentationLoading}
                      onClick={() => handleGeneratePresentationGuide(false)}
                      className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-medium text-indigo-900 hover:bg-indigo-50 disabled:opacity-50"
                    >
                      {presentationLoading ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Actualizando...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          Regenerar guion
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={downloadingPresentationPdf}
                      onClick={() => handleDownloadStudyPdf({ mode: "presentation_guide" })}
                      className="inline-flex items-center gap-1.5 rounded bg-indigo-950 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-900 disabled:bg-zinc-400"
                    >
                      {downloadingPresentationPdf ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Generando PDF...
                        </>
                      ) : (
                        <>
                          <Download className="h-3.5 w-3.5" />
                          Descargar PDF: Guía de Presentación
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={presentationLoading || downloadingPresentationPdf}
                      onClick={() => handleGeneratePresentationGuide(false)}
                      className="inline-flex items-center gap-1.5 rounded border border-indigo-300 bg-white px-3 py-1.5 text-xs font-medium text-indigo-950 hover:bg-indigo-50 disabled:opacity-50"
                    >
                      {presentationLoading ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Generando guion...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          Ver aquí
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={presentationLoading || downloadingPresentationPdf}
                      onClick={() => handleGeneratePresentationGuide(true)}
                      className="inline-flex items-center gap-1.5 rounded bg-indigo-950 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-900 disabled:bg-zinc-400"
                    >
                      {presentationLoading ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Preparando guion y PDF...
                        </>
                      ) : downloadingPresentationPdf ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Descargando PDF...
                        </>
                      ) : (
                        <>
                          <Download className="h-3.5 w-3.5" />
                          Generar y descargar PDF de Presentación
                        </>
                      )}
                    </button>
                  </>
                )}
              </div>
            </div>

            {prepKit.presentationGuide && showPresentationDetails && (
              <div className="mt-4 space-y-3 border-t border-indigo-100 pt-3 text-xs">
                {/* 1. Saludo y Pitch 60s */}
                <div className="rounded border border-indigo-200 bg-indigo-50/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-900">
                      1. Cómo presentarte (Saludo + Pitch listo para decir en 1ª persona)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText("pres-open", prepKit.presentationGuide!.openingGreetingScript)
                      }
                      className="rounded border border-indigo-200 bg-white px-1.5 py-0.5 text-[10px] text-indigo-900 hover:bg-indigo-50"
                    >
                      {copiedKey === "pres-open" ? "Copiado" : "Copiar"}
                    </button>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-zinc-900">
                    {prepKit.presentationGuide.openingGreetingScript}
                  </p>
                </div>

                {/* 2. Datos de la empresa + Info valiosa de ti */}
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <div className="space-y-2 rounded border border-zinc-200 bg-zinc-50 p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-700">
                      2. Datos clave de {company}
                    </div>
                    <p className="leading-relaxed text-zinc-800">
                      <strong>Qué hacen:</strong>{" "}
                      {prepKit.presentationGuide.companyOverview.whatTheyDo}
                    </p>
                    <p className="leading-relaxed text-zinc-800">
                      <strong>Misión del puesto:</strong>{" "}
                      {prepKit.presentationGuide.companyOverview.roleMission}
                    </p>
                    <ul className="space-y-1 text-[11px] text-zinc-800">
                      {prepKit.presentationGuide.companyOverview.keyFactsToMention.map(
                        (fact, fIdx) => (
                          <li key={fIdx} className="flex items-start gap-1.5">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-800" />
                            <span>{fact}</span>
                          </li>
                        )
                      )}
                    </ul>
                    <div className="rounded border border-indigo-200 bg-white p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase text-indigo-900">
                          Guion listo: &ldquo;¿Por qué quieres trabajar en {company}?&rdquo;
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(
                              "pres-why",
                              prepKit.presentationGuide!.companyOverview.whyThisCompanyScript
                            )
                          }
                          className="rounded border border-zinc-200 px-1.5 py-0.5 text-[10px] text-zinc-700 hover:bg-zinc-50"
                        >
                          {copiedKey === "pres-why" ? "Copiado" : "Copiar"}
                        </button>
                      </div>
                      <p className="mt-1 leading-relaxed text-zinc-900">
                        {prepKit.presentationGuide.companyOverview.whyThisCompanyScript}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 rounded border border-zinc-200 bg-zinc-50 p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-700">
                      3. Información valiosa de ti (Tus cartas fuertes en 1ª persona)
                    </div>
                    <ul className="space-y-1 text-[11px] text-zinc-800">
                      {prepKit.presentationGuide.myValuableInfo.valuePropositionBullets.map(
                        (val, vIdx) => (
                          <li key={vIdx} className="flex items-start gap-1.5">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-700" />
                            <span>{val}</span>
                          </li>
                        )
                      )}
                    </ul>
                    {prepKit.presentationGuide.myValuableInfo.spokenExperienceStories.length >
                      0 && (
                      <div className="space-y-1.5 pt-1">
                        <div className="text-[10px] font-semibold uppercase text-zinc-600">
                          Guiones cortos de tu experiencia (listos para decir)
                        </div>
                        {prepKit.presentationGuide.myValuableInfo.spokenExperienceStories.map(
                          (st, sIdx) => (
                            <div
                              key={sIdx}
                              className="rounded border border-zinc-200 bg-white p-2 text-[11px]"
                            >
                              <div className="font-semibold text-zinc-950">
                                {st.company} — {st.role}
                              </div>
                              <p className="mt-0.5 leading-relaxed text-zinc-800">{st.script}</p>
                            </div>
                          )
                        )}
                      </div>
                    )}
                    <div className="rounded border border-indigo-200 bg-white p-2.5">
                      <div className="text-[10px] font-semibold uppercase text-indigo-900">
                        Frase de cierre fuerte (1ª persona)
                      </div>
                      <p className="mt-1 leading-relaxed text-zinc-900">
                        {prepKit.presentationGuide.myValuableInfo.closingPitchScript}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 4. Preguntas que te pueden hacer sobre ti */}
                {prepKit.presentationGuide.questionsAboutMe.length > 0 && (
                  <div>
                    <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-700">
                      4. Preguntas que te pueden hacer sobre ti (Respuestas listas en 1ª persona)
                    </div>
                    <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                      {prepKit.presentationGuide.questionsAboutMe.map((qa, qIdx) => (
                        <div
                          key={qIdx}
                          className="rounded border border-zinc-200 bg-zinc-50 p-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-semibold text-zinc-950">
                              {qIdx + 1}. {qa.question}
                            </div>
                            <button
                              type="button"
                              onClick={() => copyText(`pres-qa-${qIdx}`, qa.spokenAnswer)}
                              className="shrink-0 rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] text-zinc-700 hover:bg-zinc-50"
                            >
                              {copiedKey === `pres-qa-${qIdx}` ? "Copiado" : "Copiar"}
                            </button>
                          </div>
                          <p className="mt-1.5 leading-relaxed text-zinc-800">{qa.spokenAnswer}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 1.5 Guided 4-Step Study Methodology */}
          {prepKit.studyMethodology && prepKit.studyMethodology.length > 0 && (
            <section className="rounded border border-zinc-200 bg-white p-4">
              <div className="mb-3 flex items-center gap-2">
                <Layers className="h-4 w-4 text-zinc-800" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-800">
                  Metodología de estudio recomendada (paso a paso)
                </h3>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {prepKit.studyMethodology.map((step) => (
                  <div
                    key={step.stepNumber}
                    className="rounded border border-zinc-200 bg-zinc-50 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-zinc-950 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Paso {step.stepNumber}
                      </span>
                      <span className="text-[10px] font-medium text-zinc-500">
                        {step.duration}
                      </span>
                    </div>
                    <div className="mt-1.5 font-semibold text-zinc-950">{step.title}</div>
                    <p className="mt-1 text-[11px] leading-relaxed text-zinc-700">{step.action}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 2. Robust Study Plan (Vacancy <-> CV Cross-Reference + Links + Deep Dive + Flashcards) */}
          <section className="rounded border border-zinc-200 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-zinc-800" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-800">
                  Qué estudiar: cruce Vacante ↔ Tu CV ({doneTopics}/{totalTopics})
                </h3>
              </div>

              <div className="flex flex-wrap gap-1 text-[11px]">
                {(
                  [
                    { id: "all", label: `Todos (${totalTopics})` },
                    { id: "defensa_cv", label: "Defensa de tu CV" },
                    { id: "brecha_critica", label: "Brechas críticas" },
                    { id: "refuerzo_tecnico", label: "Refuerzo técnico" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPhaseFilter(tab.id)}
                    className={`rounded border px-2 py-0.5 font-medium ${
                      phaseFilter === tab.id
                        ? "border-zinc-950 bg-zinc-950 text-white"
                        : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {visibleTopics.map((topic) => {
                const links = buildVerifiedStudyLinks(
                  topic.topic,
                  topic.keyConcepts,
                  prepKit.language
                );
                const phaseInfo = topic.studyPhase ? PHASE_META[topic.studyPhase] : null;
                const isDeepExpanded = Boolean(expandedDeepIds[topic.id]);
                const isDeepLoading = deepLoadingId === topic.id;

                return (
                  <div
                    key={topic.id}
                    className={`rounded border p-4 transition-colors ${
                      topic.checked
                        ? "border-emerald-200 bg-emerald-50/30"
                        : "border-zinc-200 bg-zinc-50/50"
                    }`}
                  >
                    {/* Card Header */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleStudyTopic(topic.id)}
                        className="flex items-start gap-2 text-left"
                      >
                        {topic.checked ? (
                          <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                        ) : (
                          <Square className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                        )}
                        <span
                          className={`text-sm font-semibold ${
                            topic.checked ? "text-emerald-950 line-through" : "text-zinc-950"
                          }`}
                        >
                          {topic.topic}
                        </span>
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {phaseInfo && (
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${phaseInfo.cls}`}
                          >
                            {phaseInfo.label}
                          </span>
                        )}
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            topic.priority === "alta"
                              ? "border-rose-200 bg-rose-50 text-rose-900"
                              : "border-zinc-200 bg-white text-zinc-600"
                          }`}
                        >
                          Prioridad {topic.priority}
                        </span>
                      </div>
                    </div>

                    {/* Vacancy <-> CV Cross-Reference Strip */}
                    {(topic.vacancyRequirement || topic.cvEvidence || topic.studyFocus) && (
                      <div className="mt-2.5 grid grid-cols-1 gap-2 rounded border border-zinc-200 bg-white p-2.5 text-[11px] md:grid-cols-3">
                        {topic.vacancyRequirement && (
                          <div>
                            <div className="font-semibold uppercase tracking-wider text-[10px] text-zinc-500">
                              Qué pide la vacante
                            </div>
                            <p className="mt-0.5 text-zinc-800">{topic.vacancyRequirement}</p>
                          </div>
                        )}
                        {topic.cvEvidence && (
                          <div>
                            <div className="font-semibold uppercase tracking-wider text-[10px] text-indigo-800">
                              Qué dice tu CV enviado
                            </div>
                            <p className="mt-0.5 text-zinc-800">{topic.cvEvidence}</p>
                          </div>
                        )}
                        {topic.studyFocus && (
                          <div>
                            <div className="font-semibold uppercase tracking-wider text-[10px] text-emerald-800">
                              Qué debes dominar
                            </div>
                            <p className="mt-0.5 font-medium text-zinc-950">{topic.studyFocus}</p>
                          </div>
                        )}
                      </div>
                    )}

                    {!topic.vacancyRequirement && (
                      <p className="mt-1.5 pl-6 text-xs text-zinc-600">{topic.whyTheyAsk}</p>
                    )}

                    {/* Core Concepts + Practical Examples */}
                    <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                          Acordeón de conceptos clave
                        </div>
                        <ul className="mt-1.5 space-y-1 text-xs text-zinc-800">
                          {topic.keyConcepts.map((kc, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-800" />
                              <span className="leading-relaxed">{kc}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {topic.practicalExamples && topic.practicalExamples.length > 0 && (
                        <div>
                          <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                            <Terminal className="h-3 w-3" />
                            Ejemplos prácticos / comandos / flujos
                          </div>
                          <ul className="mt-1.5 space-y-1.5">
                            {topic.practicalExamples.map((ex, i) => (
                              <li
                                key={i}
                                className="rounded border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-[11px] leading-relaxed text-zinc-900"
                              >
                                {ex}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* Interview Trap Warning */}
                    {topic.interviewTraps && (
                      <div className="mt-2.5 flex items-start gap-2 rounded border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-950">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                        <span>
                          <strong>Evita este error en entrevista:</strong> {topic.interviewTraps}
                        </span>
                      </div>
                    )}

                    {/* Verified Links + Deep Dive Action Bar */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                          Recursos verificados:
                        </span>
                        {links.map((lnk) => (
                          <a
                            key={lnk.url}
                            href={lnk.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-800 hover:border-zinc-950"
                          >
                            {lnk.title}
                            <ExternalLink className="h-2.5 w-2.5 text-zinc-500" />
                          </a>
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {topic.deepDive ? (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDeepIds((prev) => ({
                                ...prev,
                                [topic.id]: !prev[topic.id],
                              }))
                            }
                            className="inline-flex items-center gap-1 rounded border border-indigo-300 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-950 hover:bg-indigo-100"
                          >
                            {isDeepExpanded ? (
                              <>
                                <ChevronUp className="h-3.5 w-3.5" />
                                Ocultar guía profunda
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3.5 w-3.5" />
                                Ver guía profunda + Flashcards
                              </>
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isDeepLoading}
                            onClick={() => handleDeepDiveTopic(topic.id)}
                            className="inline-flex items-center gap-1.5 rounded bg-zinc-950 px-3 py-1 text-[11px] font-medium text-white hover:bg-zinc-800 disabled:bg-zinc-400"
                          >
                            {isDeepLoading ? (
                              <>
                                <Loader2 className="h-3 w-3 animate-spin" />
                                Generando guía completa...
                              </>
                            ) : (
                              <>
                                <Sparkles className="h-3 w-3" />
                                Profundizar tema + Flashcards
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Expanded Deep-Dive Textbook Module + Interactive Flashcards */}
                    {topic.deepDive && isDeepExpanded && (
                      <div className="mt-3 space-y-3 rounded border border-indigo-200 bg-white p-4 text-xs">
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-900">
                            Explicación técnica aplicada a {company}
                          </div>
                          <p className="mt-1 whitespace-pre-wrap leading-relaxed text-zinc-800">
                            {topic.deepDive.executiveExplanation}
                          </p>
                        </div>

                        {topic.deepDive.stepByStepFramework.length > 0 && (
                          <div>
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-600">
                              Framework / Paso a paso operativo para explicar en entrevista
                            </div>
                            <ol className="mt-1.5 space-y-1">
                              {topic.deepDive.stepByStepFramework.map((st, idx) => (
                                <li key={idx} className="flex items-start gap-2 text-zinc-800">
                                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded bg-zinc-900 text-[10px] font-semibold text-white">
                                    {idx + 1}
                                  </span>
                                  <span className="leading-relaxed">{st}</span>
                                </li>
                              ))}
                            </ol>
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <div className="rounded border border-zinc-200 bg-zinc-50 p-3">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-600">
                              Caso práctico simulado de entrevista
                            </div>
                            <p className="mt-1 font-medium text-zinc-950">
                              {topic.deepDive.realCaseSimulation.scenario}
                            </p>
                            <div className="mt-2 text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                              Resolución experta paso a paso
                            </div>
                            <p className="mt-1 whitespace-pre-wrap leading-relaxed text-zinc-800">
                              {topic.deepDive.realCaseSimulation.expertResolution}
                            </p>
                          </div>

                          <div className="space-y-3 rounded border border-indigo-200 bg-indigo-50/40 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-900">
                                  Cómo conectarlo con tu CV real (Cómo lo hiciste paso a paso)
                                </div>
                                {topic.deepDive.cvNarrative?.methodologyUsed && (
                                  <span className="mt-0.5 inline-block rounded bg-indigo-900 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-white">
                                    Metodología: {topic.deepDive.cvNarrative.methodologyUsed}
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                disabled={isDeepLoading}
                                onClick={() => handleDeepDiveTopic(topic.id)}
                                title="Regenerar guía paso a paso y preguntas"
                                className="rounded border border-indigo-200 bg-white px-2 py-0.5 text-[10px] font-medium text-indigo-900 hover:bg-indigo-50 disabled:opacity-50"
                              >
                                {isDeepLoading ? "Actualizando..." : "Regenerar explicación"}
                              </button>
                            </div>

                            {topic.deepDive.cvNarrative ? (
                              <div className="space-y-2.5">
                                <div>
                                  <div className="text-[10px] font-semibold uppercase text-zinc-600">
                                    1. Situación / Contexto
                                  </div>
                                  <p className="mt-0.5 leading-relaxed text-zinc-800">
                                    {topic.deepDive.cvNarrative.situation}
                                  </p>
                                </div>

                                <div>
                                  <div className="text-[10px] font-semibold uppercase text-zinc-600">
                                    2. Cómo lo hice paso a paso
                                  </div>
                                  <ol className="mt-1 space-y-1">
                                    {topic.deepDive.cvNarrative.stepByStepHowIDidIt.map((s, sIdx) => (
                                      <li key={sIdx} className="flex items-start gap-1.5 text-zinc-800">
                                        <span className="font-semibold text-indigo-900">
                                          {sIdx + 1}.
                                        </span>
                                        <span className="leading-relaxed">{s}</span>
                                      </li>
                                    ))}
                                  </ol>
                                </div>

                                <div>
                                  <div className="text-[10px] font-semibold uppercase text-zinc-600">
                                    3. Validación y resultado
                                  </div>
                                  <p className="mt-0.5 leading-relaxed text-zinc-800">
                                    {topic.deepDive.cvNarrative.resultAndValidation}
                                  </p>
                                </div>

                                <div className="rounded border border-indigo-200 bg-white p-2.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[10px] font-semibold uppercase text-indigo-900">
                                      Guion claro en 1ª persona (listo para decir en entrevista)
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        copyText(
                                          `story-${topic.id}`,
                                          topic.deepDive!.cvNarrative!.spokenScript
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded border border-zinc-200 px-1.5 py-0.5 text-[10px] text-zinc-700 hover:bg-zinc-50"
                                    >
                                      {copiedKey === `story-${topic.id}` ? "Copiado" : "Copiar"}
                                    </button>
                                  </div>
                                  <p className="mt-1 whitespace-pre-wrap leading-relaxed text-zinc-900">
                                    {topic.deepDive.cvNarrative.spokenScript}
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <p className="leading-relaxed text-zinc-800">
                                {topic.deepDive.howToConnectWithYourCv}
                              </p>
                            )}

                            {/* Interactive Clarifying Questions to make the explanation 100% real */}
                            {topic.deepDive.cvClarifyingQuestions &&
                              topic.deepDive.cvClarifyingQuestions.length > 0 && (
                                <div className="space-y-2 border-t border-indigo-200 pt-2.5">
                                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-700">
                                    Responde estas preguntas rápidas para construir tu explicación
                                    100% real:
                                  </div>
                                  {topic.deepDive.cvClarifyingQuestions.map((cq, qIdx) => {
                                    const val =
                                      storyDrafts[topic.id]?.[cq.id] ?? cq.userAnswer ?? "";
                                    return (
                                      <div key={cq.id}>
                                        <label className="block text-[11px] font-medium text-zinc-900">
                                          {qIdx + 1}. {cq.question}
                                        </label>
                                        <input
                                          type="text"
                                          value={val}
                                          onChange={(e) =>
                                            setStoryDrafts((prev) => ({
                                              ...prev,
                                              [topic.id]: {
                                                ...(prev[topic.id] || {}),
                                                [cq.id]: e.target.value,
                                              },
                                            }))
                                          }
                                          placeholder={cq.placeholder}
                                          className="mt-1 w-full rounded border border-zinc-300 bg-white px-2 py-1 text-[11px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none"
                                        />
                                      </div>
                                    );
                                  })}

                                  <div className="flex justify-end pt-1">
                                    <button
                                      type="button"
                                      disabled={storySavingId === topic.id}
                                      onClick={() => handleBuildCvStory(topic)}
                                      className="inline-flex items-center gap-1.5 rounded bg-indigo-900 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-indigo-800 disabled:bg-zinc-400"
                                    >
                                      {storySavingId === topic.id ? (
                                        <>
                                          <Loader2 className="h-3 w-3 animate-spin" />
                                          Redactando tu explicación real...
                                        </>
                                      ) : (
                                        <>
                                          <Sparkles className="h-3 w-3" />
                                          Construir explicación con mis respuestas
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>
                              )}
                          </div>
                        </div>

                        {/* Interactive Active-Recall Flashcards */}
                        {topic.deepDive.quickFlashcards.length > 0 && (
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-600">
                                Flashcards de autoevaluación (haz clic en cada pregunta para revelar
                                la respuesta)
                              </div>
                              <button
                                type="button"
                                disabled={downloadingDossierKey === topic.id}
                                onClick={() =>
                                  handleDownloadStudyPdf({
                                    mode: "flashcards_dossier",
                                    topicId: topic.id,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
                              >
                                {downloadingDossierKey === topic.id ? (
                                  <>
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    Generando PDF...
                                  </>
                                ) : (
                                  <>
                                    <Download className="h-3 w-3" />
                                    PDF de este tema (CV + Caso + Flashcards)
                                  </>
                                )}
                              </button>
                            </div>
                            <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
                              {topic.deepDive.quickFlashcards.map((fc, fIdx) => {
                                const cardKey = `${topic.id}-fc-${fIdx}`;
                                const open = Boolean(revealedFlashcards[cardKey]);
                                return (
                                  <button
                                    key={cardKey}
                                    type="button"
                                    onClick={() =>
                                      setRevealedFlashcards((prev) => ({
                                        ...prev,
                                        [cardKey]: !prev[cardKey],
                                      }))
                                    }
                                    className="rounded border border-zinc-200 bg-zinc-50 p-2.5 text-left transition-colors hover:border-zinc-400"
                                  >
                                    <div className="font-semibold text-zinc-950">
                                      P{fIdx + 1}: {fc.question}
                                    </div>
                                    {open ? (
                                      <p className="mt-1.5 border-t border-zinc-200 pt-1.5 leading-relaxed text-zinc-800">
                                        {fc.answer}
                                      </p>
                                    ) : (
                                      <span className="mt-1 inline-block text-[10px] font-medium text-indigo-700">
                                        Clic para ver respuesta modelo
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Dedicated Final Export Card: Conexión con tu CV + Casos Simulados + Todas las Flashcards */}
            {totalTopics > 0 && (
              <div className="mt-4 rounded border border-indigo-200 bg-indigo-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-indigo-950">
                      Cuadernillo PDF final: Conexión con tu CV + Casos Simulados + Todas las
                      Flashcards
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-700">
                      {deepReadyTopics.length} de {totalTopics} temas profundizados ·{" "}
                      <strong>{totalFlashcardsCount} flashcards</strong> listas para repasar en PDF.
                      {pendingDeepCount > 0 &&
                        ` Faltan ${pendingDeepCount} temas por profundizar para incluir todos los casos simulados y flashcards.`}
                    </p>
                    {batchDeepProgress && (
                      <p className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-indigo-900">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Generando módulo {batchDeepProgress.current} de {batchDeepProgress.total}:{" "}
                        {batchDeepProgress.topicName}...
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {pendingDeepCount > 0 && deepReadyTopics.length > 0 && (
                      <button
                        type="button"
                        disabled={Boolean(batchDeepProgress) || downloadingDossierKey === "all"}
                        onClick={() => handleDownloadStudyPdf({ mode: "flashcards_dossier" })}
                        className="inline-flex items-center gap-1.5 rounded border border-indigo-300 bg-white px-3 py-1.5 text-xs font-medium text-indigo-950 hover:bg-indigo-50 disabled:opacity-50"
                      >
                        {downloadingDossierKey === "all" ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Generando PDF...
                          </>
                        ) : (
                          <>
                            <Download className="h-3.5 w-3.5" />
                            Descargar PDF solo con los {deepReadyTopics.length} listos
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={Boolean(batchDeepProgress) || downloadingDossierKey === "all"}
                      onClick={() => handleCompleteAllAndDownloadDossier(true)}
                      className="inline-flex items-center gap-1.5 rounded bg-indigo-950 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-900 disabled:bg-zinc-400"
                    >
                      {batchDeepProgress ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Completando {batchDeepProgress.current}/{batchDeepProgress.total}...
                        </>
                      ) : downloadingDossierKey === "all" ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Generando PDF...
                        </>
                      ) : pendingDeepCount > 0 ? (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          Completar todos ({pendingDeepCount}) y descargar PDF
                        </>
                      ) : (
                        <>
                          <Download className="h-3.5 w-3.5" />
                          Descargar PDF completo ({totalFlashcardsCount} flashcards)
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* 3. Keywords & Vocabulary Cheat Sheet */}
          <section className="rounded border border-zinc-200 bg-white p-4">
            <div className="mb-3 flex items-center gap-2">
              <Tag className="h-4 w-4 text-zinc-800" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-800">
                Palabras clave y términos que conviene mencionar ({prepKit.keywordsToUse.length})
              </h3>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {prepKit.keywordsToUse.map((kw, idx) => (
                <div
                  key={`${kw.keyword}-${idx}`}
                  className="rounded border border-zinc-200 bg-zinc-50 p-2.5 text-xs"
                >
                  <div className="font-semibold text-zinc-950">{kw.keyword}</div>
                  <p className="mt-0.5 text-[11px] leading-snug text-zinc-600">{kw.howToUse}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 4. Experience Talking Points (Aligned to Sent CV) */}
          <section className="rounded border border-zinc-200 bg-white p-4">
            <div className="mb-3 flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-zinc-800" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-800">
                Qué decir de tu experiencia según el CV que enviaste
              </h3>
            </div>
            <div className="space-y-3">
              {prepKit.experienceTalkingPoints.map((exp, idx) => (
                <article
                  key={`${exp.company}-${idx}`}
                  className="rounded border border-zinc-200 bg-zinc-50/60 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-zinc-200 pb-1.5">
                    <h4 className="font-semibold text-zinc-950">
                      {exp.company} — {exp.role}
                    </h4>
                  </div>

                  <div className="mt-2.5 grid grid-cols-1 gap-3 lg:grid-cols-3">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                        Enfoque a destacar
                      </div>
                      <p className="mt-1 leading-relaxed text-zinc-800">{exp.angleToHighlight}</p>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                        Historia STAR lista (45 seg)
                      </div>
                      <p className="mt-1 leading-relaxed text-zinc-900">{exp.starStory}</p>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-800">
                        Posible repregunta difícil
                      </div>
                      <p className="mt-1 leading-relaxed text-zinc-800">{exp.possibleFollowUp}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* 5. Likely Questions + Smart Questions to Ask */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <section className="rounded border border-zinc-200 bg-white p-4 lg:col-span-2">
              <div className="mb-3 flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-zinc-800" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-800">
                  Preguntas probables de esta etapa ({prepKit.likelyQuestions.length})
                </h3>
              </div>
              <div className="space-y-3">
                {prepKit.likelyQuestions.map((lq, idx) => (
                  <div key={idx} className="rounded border border-zinc-200 bg-zinc-50 p-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-zinc-950">
                        {idx + 1}. {lq.question}
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(`q-${idx}`, lq.suggestedAnswer)}
                        className="shrink-0 rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] text-zinc-700 hover:bg-zinc-100"
                      >
                        {copiedKey === `q-${idx}` ? "Copiado" : "Copiar"}
                      </button>
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      Qué evalúan: {lq.whatTheyEvaluate}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap rounded border border-zinc-200 bg-white p-2.5 leading-relaxed text-zinc-900">
                      {lq.suggestedAnswer}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-4">
              <div className="rounded border border-zinc-200 bg-white p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-800">
                  Preguntas inteligentes para hacer al final
                </h3>
                <ul className="mt-2.5 space-y-2 text-xs text-zinc-800">
                  {prepKit.questionsToAsk.map((q, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded bg-zinc-950 text-[10px] font-semibold text-white">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{q}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <VacancyQA
                applicationId={applicationId}
                company={company}
                roleTitle={roleTitle}
                messages={chatMessages}
                onMessagesChange={onChatMessagesChange}
                compactHeight
              />
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
