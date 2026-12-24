"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Code2,
  FileImage,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  UserCog,
  X,
} from "lucide-react";
import type {
  EnrichmentAnswer,
  EnrichmentQuestion,
  ExperienceItem,
  MasterProfile,
} from "@/types/master-profile";

interface Phase2EnrichmentProps {
  profile: MasterProfile;
  isEnriched: boolean;
  onProfileSaved: (profile: MasterProfile, isEnriched: boolean) => void;
  onNextPhase: () => void;
}

const CATEGORY_LABELS: Record<EnrichmentQuestion["category"], string> = {
  datos_faltantes: "Datos faltantes",
  roles: "Roles objetivo",
  metricas: "Métricas y logros",
  herramientas: "Herramientas",
  logistica: "Ubicación y modalidad",
};

const WORK_MODALITIES = [
  { value: "presencial", label: "Presencial" },
  { value: "hibrido", label: "Híbrido" },
  { value: "remoto", label: "Remoto" },
];

export function Phase2Enrichment({
  profile,
  isEnriched,
  onProfileSaved,
  onNextPhase,
}: Phase2EnrichmentProps) {
  const [activeTab, setActiveTab] = useState<"interview" | "import" | "editor">("interview");

  // Interview state
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [consolidating, setConsolidating] = useState(false);
  const [diagnostic, setDiagnostic] = useState<string | null>(null);
  const [detectedGaps, setDetectedGaps] = useState<string[]>([]);
  const [questions, setQuestions] = useState<EnrichmentQuestion[]>([]);
  const [answersMap, setAnswersMap] = useState<Record<string, { answer: string; skipped: boolean }>>(
    {}
  );

  // Multimodal Evidence / Certifications Importer state
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [evidenceNotes, setEvidenceNotes] = useState("");
  const [importingEvidence, setImportingEvidence] = useState(false);
  const [importHighlights, setImportHighlights] = useState<string[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const evidenceInputRef = useRef<HTMLInputElement>(null);

  // Per-experience deep-dive mining state
  const [deepDiveExpId, setDeepDiveExpId] = useState<string | null>(null);
  const [deepDiveLoading, setDeepDiveLoading] = useState(false);
  const [deepDiveQuestions, setDeepDiveQuestions] = useState<
    Array<{ id: string; focus: string; question: string; placeholder: string }>
  >([]);
  const [deepDiveAnswers, setDeepDiveAnswers] = useState<Record<string, string>>({});
  const [deepDiveSaving, setDeepDiveSaving] = useState(false);

  // Editor state (auto-synced whenever profile changes from vacancies or imports!)
  const [draft, setDraft] = useState<MasterProfile>(profile);
  const [savingEditor, setSavingEditor] = useState(false);
  const [showJson, setShowJson] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const vacancySyncedFacts = (profile.verifiedFacts || []).filter(
    (f) => f.source === "phase3_vacancy_fit" || f.source === "evidence_import"
  );

  const handleEvidenceFilesAdded = (fileList: FileList | null) => {
    if (!fileList) return;
    const valid = Array.from(fileList).filter((f) =>
      /\.(jpe?g|png|webp|pdf)$/i.test(f.name)
    );
    if (valid.length === 0) {
      setError("Sube imágenes (JPG, PNG, WebP) o archivos PDF de tus certificaciones o constancias.");
      return;
    }
    setError(null);
    setEvidenceFiles((prev) => [...prev, ...valid]);
  };

  const handleImportEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (evidenceFiles.length === 0 && !evidenceNotes.trim()) {
      setError("Agrega al menos una imagen/PDF de certificación o escribe información nueva.");
      return;
    }

    setImportingEvidence(true);
    setError(null);
    setFeedback(null);
    setImportHighlights([]);

    try {
      const formData = new FormData();
      evidenceFiles.forEach((f) => formData.append("files", f));
      if (evidenceNotes.trim()) {
        formData.append("notes", evidenceNotes.trim());
      }

      const res = await fetch("/api/profile/import-evidence", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo importar la información.");

      onProfileSaved(data.profile, true);
      setEvidenceFiles([]);
      setEvidenceNotes("");
      setImportHighlights(data.extractedItems || []);
      setFeedback(
        data.importSummary || "Información y certificaciones agregadas al Perfil Maestro."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al analizar las imágenes/documentos.");
    } finally {
      setImportingEvidence(false);
    }
  };

  const handleStartInterview = async () => {
    setLoadingQuestions(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/profile/interview", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo iniciar la entrevista.");

      setDiagnostic(data.diagnosticSummary || null);
      setDetectedGaps(data.detectedGaps || []);
      setQuestions(data.questions || []);

      const initMap: Record<string, { answer: string; skipped: boolean }> = {};
      (data.questions || []).forEach((q: EnrichmentQuestion) => {
        initMap[q.id] = { answer: "", skipped: false };
      });
      setAnswersMap(initMap);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al analizar brechas del perfil.");
    } finally {
      setLoadingQuestions(false);
    }
  };

  const handleConsolidate = async () => {
    setConsolidating(true);
    setError(null);
    setFeedback(null);
    try {
      const answers: EnrichmentAnswer[] = questions.map((q) => ({
        questionId: q.id,
        question: q.question,
        answer: answersMap[q.id]?.answer || "",
        skipped: answersMap[q.id]?.skipped || false,
        relatedExperienceId: q.relatedExperienceId,
      }));

      const res = await fetch("/api/profile/consolidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al consolidar respuestas.");

      onProfileSaved(data.profile, true);
      setFeedback(
        "Perfil Maestro consolidado y guardado en SQLite. Puedes revisarlo en el editor o avanzar a Fase 3."
      );
      setActiveTab("editor");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al consolidar el Perfil Maestro.");
    } finally {
      setConsolidating(false);
    }
  };

  const handleStartDeepDive = async (expId: string) => {
    setDeepDiveExpId(expId);
    setDeepDiveLoading(true);
    setDeepDiveQuestions([]);
    setDeepDiveAnswers({});
    setError(null);
    try {
      const res = await fetch("/api/profile/deep-dive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ experienceId: expId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudieron generar preguntas.");
      setDeepDiveQuestions(data.questions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al analizar esta experiencia.");
      setDeepDiveExpId(null);
    } finally {
      setDeepDiveLoading(false);
    }
  };

  const handleSaveDeepDive = async (expId: string) => {
    const answers: EnrichmentAnswer[] = deepDiveQuestions
      .filter((q) => (deepDiveAnswers[q.id] || "").trim().length > 0)
      .map((q) => ({
        questionId: q.id,
        question: `[${q.focus}] ${q.question}`,
        answer: (deepDiveAnswers[q.id] || "").trim(),
        relatedExperienceId: expId,
      }));

    if (answers.length === 0) {
      setDeepDiveExpId(null);
      return;
    }

    setDeepDiveSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/profile/consolidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudieron guardar los logros.");
      onProfileSaved(data.profile, true);
      setDeepDiveExpId(null);
      setDeepDiveQuestions([]);
      setFeedback("Experiencia reforzada con métricas y herramientas verificadas en tu Perfil Maestro.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al consolidar esta experiencia.");
    } finally {
      setDeepDiveSaving(false);
    }
  };

  const handleSaveEditor = async () => {
    setSavingEditor(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile: draft, isEnriched: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo guardar el Perfil Maestro.");
      onProfileSaved(data.profile, data.isEnriched);
      setFeedback("Cambios del Perfil Maestro guardados correctamente.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar cambios.");
    } finally {
      setSavingEditor(false);
    }
  };

  const updateExperience = (idx: number, patch: Partial<ExperienceItem>) => {
    setDraft((prev) => {
      const nextExps = [...prev.experiences];
      nextExps[idx] = { ...nextExps[idx], ...patch };
      return { ...prev, experiences: nextExps };
    });
  };

  const toggleModality = (mod: string) => {
    setDraft((prev) => {
      const exists = prev.preferences.workModalities.includes(mod);
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          workModalities: exists
            ? prev.preferences.workModalities.filter((m) => m !== mod)
            : [...prev.preferences.workModalities, mod],
        },
      };
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-zinc-200 pb-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Fase 2 de 4
          </span>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-950">
            Entrevista, Certificaciones e Información del Perfil Maestro
          </h2>
          <p className="text-xs text-zinc-600">
            Se actualiza automáticamente con lo que confirmas en cada vacante y te permite importar
            certificaciones con imágenes o PDFs sin capturarlas a mano.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded border border-zinc-200 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab("interview")}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium ${
                activeTab === "interview"
                  ? "bg-zinc-950 text-white"
                  : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Entrevista
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("import")}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium ${
                activeTab === "import"
                  ? "bg-zinc-950 text-white"
                  : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              <Award className="h-3.5 w-3.5" />
              Subir Certificados / Info
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("editor")}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium ${
                activeTab === "editor"
                  ? "bg-zinc-950 text-white"
                  : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              <UserCog className="h-3.5 w-3.5" />
              Editor ({profile.certifications.length} cert.)
            </button>
          </div>

          <button
            type="button"
            onClick={onNextPhase}
            className="inline-flex items-center gap-1.5 rounded bg-zinc-950 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
          >
            Ir a Fase 3
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
          {error}
        </div>
      )}

      {feedback && (
        <div className="space-y-1.5 rounded border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>{feedback}</span>
          </div>
          {importHighlights.length > 0 && (
            <ul className="ml-6 list-disc space-y-0.5 text-[11px] text-emerald-900">
              {importHighlights.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Live Sync Banner showing facts learned automatically from vacancies & image imports */}
      {vacancySyncedFacts.length > 0 && activeTab === "interview" && (
        <div className="rounded border border-zinc-200 bg-white p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <RefreshCw className="h-3.5 w-3.5 text-zinc-700" />
              <span className="text-xs font-semibold text-zinc-900">
                Sincronización activa con tus vacantes e importaciones ({vacancySyncedFacts.length}{" "}
                actualizaciones)
              </span>
            </div>
            <span className="text-[11px] text-zinc-500">
              La entrevista omite automáticamente lo que ya confirmaste
            </span>
          </div>
          <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-[11px] text-zinc-700">
            {vacancySyncedFacts.slice(-6).reverse().map((fact) => (
              <li key={fact.id} className="flex items-start gap-1.5">
                <span className="mt-0.5 shrink-0 rounded bg-zinc-100 px-1 py-0.5 text-[9px] font-semibold uppercase text-zinc-700">
                  {fact.source === "evidence_import" ? "Certificado/Img" : "Vacante"}
                </span>
                <span>
                  <strong className="text-zinc-900">{fact.question}:</strong> {fact.answer}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* TAB 1: GUIDED INTERVIEW */}
      {activeTab === "interview" && (
        <div className="space-y-4">
          {questions.length === 0 ? (
            <div className="rounded border border-zinc-200 bg-white p-6 text-center">
              <Sparkles className="mx-auto mb-2 h-6 w-6 text-zinc-700" />
              <h3 className="text-sm font-semibold text-zinc-950">
                {isEnriched
                  ? "Perfil Maestro sincronizado — puedes re-auditarlo para cubrir brechas restantes"
                  : "Audita tu CV base para detectar brechas y oportunidades de cuantificación"}
              </h3>
              <p className="mx-auto mt-1 max-w-xl text-xs text-zinc-600">
                La IA revisará tu Perfil Maestro actualizado (incluyendo datos confirmados en
                vacantes anteriores y certificaciones importadas) para preguntarte solo lo que aún
                falta.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  disabled={loadingQuestions}
                  onClick={handleStartInterview}
                  className="inline-flex items-center gap-2 rounded bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:bg-zinc-400"
                >
                  {loadingQuestions ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Auditando Perfil Maestro...
                    </>
                  ) : isEnriched ? (
                    "Re-auditar perfil actualizado"
                  ) : (
                    "Iniciar entrevista de enriquecimiento"
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("import")}
                  className="inline-flex items-center gap-1.5 rounded border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                >
                  <FileImage className="h-3.5 w-3.5" />
                  Subir imágenes de certificaciones
                </button>
              </div>
            </div>
          ) : (
            <>
              {(diagnostic || detectedGaps.length > 0) && (
                <div className="rounded border border-zinc-200 bg-white p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                    Diagnóstico del Perfil Maestro Actual
                  </h3>
                  {diagnostic && <p className="mt-1 text-xs text-zinc-800">{diagnostic}</p>}
                  {detectedGaps.length > 0 && (
                    <ul className="mt-2 grid grid-cols-1 gap-1 text-xs text-zinc-600 md:grid-cols-2">
                      {detectedGaps.map((gap, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-900" />
                          <span>{gap}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="space-y-3">
                {questions.map((q, index) => {
                  const state = answersMap[q.id] || { answer: "", skipped: false };
                  return (
                    <div
                      key={q.id}
                      className={`rounded border bg-white p-4 transition-opacity ${
                        state.skipped ? "border-zinc-200 opacity-60" : "border-zinc-300"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-5 w-5 items-center justify-center rounded bg-zinc-950 text-[11px] font-semibold text-white">
                            {index + 1}
                          </span>
                          <span className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-700">
                            {CATEGORY_LABELS[q.category]}
                          </span>
                          {q.priority === "alta" && (
                            <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                              Prioridad alta
                            </span>
                          )}
                        </div>

                        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-600">
                          <input
                            type="checkbox"
                            checked={state.skipped}
                            onChange={(e) =>
                              setAnswersMap((prev) => ({
                                ...prev,
                                [q.id]: { ...state, skipped: e.target.checked },
                              }))
                            }
                            className="accent-zinc-950"
                          />
                          Omitir pregunta
                        </label>
                      </div>

                      <p className="mt-2 text-xs font-semibold text-zinc-950">{q.question}</p>
                      <p className="mt-0.5 text-[11px] text-zinc-500">{q.context}</p>

                      <textarea
                        rows={2}
                        disabled={state.skipped}
                        value={state.answer}
                        onChange={(e) =>
                          setAnswersMap((prev) => ({
                            ...prev,
                            [q.id]: { ...state, answer: e.target.value },
                          }))
                        }
                        placeholder={q.placeholder}
                        className="mt-2 w-full rounded border border-zinc-300 p-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none disabled:bg-zinc-100"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between rounded border border-zinc-200 bg-white px-4 py-3">
                <button
                  type="button"
                  disabled={loadingQuestions}
                  onClick={handleStartInterview}
                  className="text-xs font-medium text-zinc-600 hover:text-zinc-950"
                >
                  Regenerar preguntas
                </button>
                <button
                  type="button"
                  disabled={consolidating}
                  onClick={handleConsolidate}
                  className="inline-flex items-center gap-2 rounded bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:bg-zinc-400"
                >
                  {consolidating ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Consolidando Perfil Maestro...
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" />
                      Consolidar respuestas en Perfil Maestro
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: MULTIMODAL IMPORT (CERTIFICATES IMAGES / PDFs / FREE-FORM INFO) */}
      {activeTab === "import" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <form
            onSubmit={handleImportEvidence}
            className="space-y-4 rounded border border-zinc-200 bg-white p-4 lg:col-span-2"
          >
            <div>
              <h3 className="text-sm font-semibold text-zinc-950">
                Importar Certificaciones, Constancias e Información por Imagen o PDF
              </h3>
              <p className="mt-0.5 text-xs text-zinc-600">
                Arrastra capturas de pantalla o PDFs de tus certificados (DataCamp, Cisco, Coursera,
                Santander, CELE, constancias laborales, proyectos) o pega texto libre. Gemini lee
                cada imagen y agrega todo automáticamente a tu Perfil Maestro sin duplicados.
              </p>
            </div>

            {/* Multi-file Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleEvidenceFilesAdded(e.dataTransfer.files);
              }}
              onClick={() => evidenceInputRef.current?.click()}
              className={`cursor-pointer rounded border-2 border-dashed p-5 text-center transition-colors ${
                dragActive
                  ? "border-zinc-950 bg-zinc-50"
                  : "border-zinc-300 bg-zinc-50/50 hover:border-zinc-500"
              }`}
            >
              <Upload className="mx-auto mb-2 h-5 w-5 text-zinc-500" />
              <p className="text-xs font-medium text-zinc-800">
                Sube una o varias imágenes (JPG, PNG, WebP) o PDFs de tus certificados
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Puedes seleccionar varios archivos a la vez (máx. 8 MB por archivo)
              </p>
              <input
                ref={evidenceInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,.pdf"
                className="hidden"
                onChange={(e) => {
                  handleEvidenceFilesAdded(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>

            {evidenceFiles.length > 0 && (
              <ul className="space-y-1">
                {evidenceFiles.map((file, idx) => (
                  <li
                    key={`${file.name}-${idx}`}
                    className="flex items-center justify-between rounded border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <FileImage className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
                      <span className="truncate font-medium text-zinc-900">{file.name}</span>
                      <span className="shrink-0 text-[11px] text-zinc-500">
                        ({(file.size / 1024).toFixed(0)} KB)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setEvidenceFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-zinc-400 hover:text-zinc-900"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {/* Free-form extra notes */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-900">
                Información adicional en texto libre (opcional)
              </label>
              <textarea
                rows={4}
                value={evidenceNotes}
                onChange={(e) => setEvidenceNotes(e.target.value)}
                placeholder="Ej. También completé curso de Docker en 2025, manejo Zabbix y Bash scripting en servidores Ubuntu, o quiero agregar un proyecto académico..."
                className="w-full rounded border border-zinc-300 p-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={importingEvidence || (evidenceFiles.length === 0 && !evidenceNotes.trim())}
                className="inline-flex items-center gap-2 rounded bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-300"
              >
                {importingEvidence ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Leyendo documentos y actualizando perfil...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Extraer e integrar al Perfil Maestro
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Right column: Current Certifications summary */}
          <div className="rounded border border-zinc-200 bg-white p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
              Certificaciones en tu Perfil ({profile.certifications.length})
            </h3>
            {profile.certifications.length === 0 ? (
              <p className="mt-2 text-xs text-zinc-500">Aún no hay certificaciones registradas.</p>
            ) : (
              <ul className="mt-2.5 space-y-2 text-xs">
                {profile.certifications.map((cert) => (
                  <li
                    key={cert.id}
                    className="rounded border border-zinc-200 bg-zinc-50 px-2.5 py-2"
                  >
                    <div className="font-semibold text-zinc-950">{cert.name}</div>
                    <div className="mt-0.5 text-[11px] text-zinc-600">
                      {cert.issuer}
                      {cert.date ? ` · ${cert.date}` : ""}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: MASTER PROFILE EDITOR */}
      {activeTab === "editor" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-zinc-200 bg-white px-4 py-2.5">
            <span className="text-xs text-zinc-600">
              Cualquier ajuste que guardes aquí se aplicará a todas tus vacantes futuras.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowJson((v) => !v)}
                className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                <Code2 className="h-3.5 w-3.5" />
                {showJson ? "Ocultar JSON" : "Ver JSON"}
              </button>
              <button
                type="button"
                disabled={savingEditor}
                onClick={handleSaveEditor}
                className="inline-flex items-center gap-1.5 rounded bg-zinc-950 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:bg-zinc-400"
              >
                {savingEditor ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Guardar Perfil Maestro
              </button>
            </div>
          </div>

          {showJson && (
            <pre className="max-h-72 overflow-auto rounded border border-zinc-300 bg-zinc-950 p-3 font-mono text-[11px] text-zinc-100">
              {JSON.stringify(draft, null, 2)}
            </pre>
          )}

          {/* Basics */}
          <section className="rounded border border-zinc-200 bg-white p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-700">
              Datos Básicos
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                  Nombre completo
                </label>
                <input
                  type="text"
                  value={draft.basics.fullName}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      basics: { ...draft.basics, fullName: e.target.value },
                    })
                  }
                  className="w-full rounded border border-zinc-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600">Correo</label>
                <input
                  type="email"
                  value={draft.basics.email}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      basics: { ...draft.basics, email: e.target.value },
                    })
                  }
                  className="w-full rounded border border-zinc-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600">Teléfono</label>
                <input
                  type="text"
                  value={draft.basics.phone}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      basics: { ...draft.basics, phone: e.target.value },
                    })
                  }
                  className="w-full rounded border border-zinc-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600">Ciudad</label>
                <input
                  type="text"
                  value={draft.basics.location.city}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      basics: {
                        ...draft.basics,
                        location: { ...draft.basics.location, city: e.target.value },
                      },
                    })
                  }
                  className="w-full rounded border border-zinc-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600">Estado</label>
                <input
                  type="text"
                  value={draft.basics.location.state}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      basics: {
                        ...draft.basics,
                        location: { ...draft.basics.location, state: e.target.value },
                      },
                    })
                  }
                  className="w-full rounded border border-zinc-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                  LinkedIn / Portafolio (principal)
                </label>
                <input
                  type="text"
                  value={draft.basics.links[0]?.url || ""}
                  onChange={(e) => {
                    const url = e.target.value;
                    const links = [...draft.basics.links];
                    if (links.length === 0) {
                      links.push({ label: "LinkedIn", url });
                    } else {
                      links[0] = { ...links[0], url };
                    }
                    setDraft({ ...draft, basics: { ...draft.basics, links } });
                  }}
                  className="w-full rounded border border-zinc-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="mt-3">
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                Titular / Título profesional (ej. Ingeniero en Computación | Soporte TI y Datos)
              </label>
              <input
                type="text"
                value={draft.basics.headline}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    basics: { ...draft.basics, headline: e.target.value },
                  })
                }
                className="w-full rounded border border-zinc-300 px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="mt-3">
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                Resumen profesional base
              </label>
              <textarea
                rows={3}
                value={draft.basics.summaryBase}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    basics: { ...draft.basics, summaryBase: e.target.value },
                  })
                }
                className="w-full rounded border border-zinc-300 p-2 text-xs"
              />
            </div>
          </section>

          {/* Preferences */}
          <section className="rounded border border-zinc-200 bg-white p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-700">
              Preferencias y Roles Objetivo
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                  Roles objetivo (separados por coma)
                </label>
                <input
                  type="text"
                  value={draft.preferences.targetRoles.join(", ")}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      preferences: {
                        ...draft.preferences,
                        targetRoles: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      },
                    })
                  }
                  placeholder="Ej. Soporte TI, Analista de Aplicativos, Full Stack Jr"
                  className="w-full rounded border border-zinc-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                  Disponibilidad
                </label>
                <input
                  type="text"
                  value={draft.preferences.availability}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      preferences: { ...draft.preferences, availability: e.target.value },
                    })
                  }
                  placeholder="Ej. Inmediata, tiempo completo"
                  className="w-full rounded border border-zinc-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-5 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-medium text-zinc-600">Modalidad:</span>
                {WORK_MODALITIES.map((mod) => (
                  <label key={mod.value} className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={draft.preferences.workModalities.includes(mod.value)}
                      onChange={() => toggleModality(mod.value)}
                      className="accent-zinc-950"
                    />
                    <span>{mod.label}</span>
                  </label>
                ))}
              </div>

              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={Boolean(draft.preferences.willingToRelocate)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      preferences: { ...draft.preferences, willingToRelocate: e.target.checked },
                    })
                  }
                  className="accent-zinc-950"
                />
                <span>Disponible para reubicación</span>
              </label>

              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={Boolean(draft.preferences.willingToTravel)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      preferences: { ...draft.preferences, willingToTravel: e.target.checked },
                    })
                  }
                  className="accent-zinc-950"
                />
                <span>Disponible para viajar</span>
              </label>
            </div>
          </section>

          {/* Experiences */}
          <section className="rounded border border-zinc-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                Experiencias ({draft.experiences.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    experiences: [
                      ...draft.experiences,
                      {
                        id: `exp-${Date.now()}`,
                        company: "",
                        role: "",
                        employmentType: null,
                        location: null,
                        startDate: "",
                        endDate: "",
                        isCurrent: false,
                        summary: "",
                        responsibilities: [],
                        achievements: [],
                        technologies: [],
                        domains: [],
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 rounded border border-zinc-300 px-2 py-1 text-[11px] font-medium text-zinc-800 hover:bg-zinc-50"
              >
                <Plus className="h-3 w-3" />
                Agregar experiencia
              </button>
            </div>

            <div className="space-y-3">
              {draft.experiences.map((exp, idx) => (
                <div key={exp.id} className="rounded border border-zinc-200 bg-zinc-50/60 p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-900">
                      {exp.company || "Nueva empresa"} — {exp.role || "Puesto"}
                    </span>
                    <div className="flex items-center gap-2">
                      {exp.company && (
                        <button
                          type="button"
                          disabled={deepDiveLoading && deepDiveExpId === exp.id}
                          onClick={() => handleStartDeepDive(exp.id)}
                          className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-800 hover:bg-zinc-100"
                        >
                          {deepDiveLoading && deepDiveExpId === exp.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Sparkles className="h-3 w-3" />
                          )}
                          Reforzar con preguntas IA
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            experiences: draft.experiences.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-zinc-400 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Inline Deep-Dive Question Panel for this Experience */}
                  {deepDiveExpId === exp.id && (
                    <div className="mb-3 rounded border border-indigo-200 bg-indigo-50/40 p-3 text-xs">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="font-semibold text-indigo-950">
                          Minería de logros XYZ para {exp.company}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDeepDiveExpId(null)}
                          className="text-zinc-500 hover:text-zinc-900"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {deepDiveLoading ? (
                        <div className="flex items-center gap-2 py-2 text-zinc-600">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Generando preguntas específicas para extraer métricas de {exp.company}...
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {deepDiveQuestions.map((dq) => (
                            <div key={dq.id}>
                              <div className="flex items-center gap-1.5">
                                <span className="rounded bg-indigo-900 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-white">
                                  {dq.focus}
                                </span>
                                <span className="font-medium text-zinc-900">{dq.question}</span>
                              </div>
                              <input
                                type="text"
                                value={deepDiveAnswers[dq.id] || ""}
                                onChange={(e) =>
                                  setDeepDiveAnswers((prev) => ({
                                    ...prev,
                                    [dq.id]: e.target.value,
                                  }))
                                }
                                placeholder={dq.placeholder}
                                className="mt-1 w-full rounded border border-zinc-300 bg-white px-2 py-1 text-xs focus:border-zinc-950 focus:outline-none"
                              />
                            </div>
                          ))}
                          <div className="flex justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setDeepDiveExpId(null)}
                              className="rounded border border-zinc-300 bg-white px-2.5 py-1 text-[11px] text-zinc-700"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={deepDiveSaving}
                              onClick={() => handleSaveDeepDive(exp.id)}
                              className="inline-flex items-center gap-1 rounded bg-zinc-950 px-3 py-1 text-[11px] font-medium text-white hover:bg-zinc-800 disabled:bg-zinc-400"
                            >
                              {deepDiveSaving ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Save className="h-3 w-3" />
                              )}
                              Integrar a {exp.company}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
                    <input
                      type="text"
                      placeholder="Empresa"
                      value={exp.company}
                      onChange={(e) => updateExperience(idx, { company: e.target.value })}
                      className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Puesto"
                      value={exp.role}
                      onChange={(e) => updateExperience(idx, { role: e.target.value })}
                      className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Inicio (ej. 2025-10)"
                      value={exp.startDate || ""}
                      onChange={(e) => updateExperience(idx, { startDate: e.target.value || null })}
                      className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Fin (vacío si es actual)"
                      value={exp.endDate || ""}
                      onChange={(e) =>
                        updateExperience(idx, {
                          endDate: e.target.value || null,
                          isCurrent: !e.target.value,
                        })
                      }
                      className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs"
                    />
                  </div>

                  <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
                    <div>
                      <label className="mb-0.5 block text-[10px] font-medium text-zinc-500">
                        Responsabilidades y logros (una línea por punto)
                      </label>
                      <textarea
                        rows={3}
                        value={exp.responsibilities.join("\n")}
                        onChange={(e) =>
                          updateExperience(idx, {
                            responsibilities: e.target.value
                              .split("\n")
                              .map((l) => l.trim())
                              .filter(Boolean),
                          })
                        }
                        className="w-full rounded border border-zinc-300 bg-white p-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[10px] font-medium text-zinc-500">
                        Tecnologías / herramientas (separadas por coma)
                      </label>
                      <textarea
                        rows={3}
                        value={exp.technologies.join(", ")}
                        onChange={(e) =>
                          updateExperience(idx, {
                            technologies: e.target.value
                              .split(",")
                              .map((t) => t.trim())
                              .filter(Boolean),
                          })
                        }
                        className="w-full rounded border border-zinc-300 bg-white p-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Certifications full editable block */}
          <section className="rounded border border-zinc-200 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                Certificaciones ({draft.certifications.length})
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("import")}
                  className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-800 hover:bg-zinc-100"
                >
                  <FileImage className="h-3 w-3" />
                  Importar con imágenes / PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      certifications: [
                        ...draft.certifications,
                        { id: `cert-${Date.now()}`, name: "", issuer: "", date: null },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded border border-zinc-300 px-2 py-1 text-[11px] font-medium text-zinc-800 hover:bg-zinc-50"
                >
                  <Plus className="h-3 w-3" />
                  Agregar manual
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {draft.certifications.map((cert, idx) => (
                <div key={cert.id} className="grid grid-cols-1 gap-2 md:grid-cols-12">
                  <input
                    type="text"
                    placeholder="Nombre del curso o certificación"
                    value={cert.name}
                    onChange={(e) => {
                      const next = [...draft.certifications];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setDraft({ ...draft, certifications: next });
                    }}
                    className="rounded border border-zinc-300 px-2 py-1 text-xs md:col-span-6"
                  />
                  <input
                    type="text"
                    placeholder="Institución (ej. DataCamp, Cisco)"
                    value={cert.issuer}
                    onChange={(e) => {
                      const next = [...draft.certifications];
                      next[idx] = { ...next[idx], issuer: e.target.value };
                      setDraft({ ...draft, certifications: next });
                    }}
                    className="rounded border border-zinc-300 px-2 py-1 text-xs md:col-span-3"
                  />
                  <input
                    type="text"
                    placeholder="Año/Fecha"
                    value={cert.date || ""}
                    onChange={(e) => {
                      const next = [...draft.certifications];
                      next[idx] = { ...next[idx], date: e.target.value || null };
                      setDraft({ ...draft, certifications: next });
                    }}
                    className="rounded border border-zinc-300 px-2 py-1 text-xs md:col-span-2"
                  />
                  <div className="flex items-center justify-end md:col-span-1">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          certifications: draft.certifications.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-zinc-400 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Skills & Languages */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <section className="rounded border border-zinc-200 bg-white p-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                  Habilidades por Categoría
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      skills: [...draft.skills, { category: "Nueva categoría", items: [] }],
                    })
                  }
                  className="text-[11px] font-medium text-zinc-700 hover:text-zinc-950"
                >
                  + Agregar grupo
                </button>
              </div>
              <div className="space-y-2">
                {draft.skills.map((group, idx) => (
                  <div key={idx} className="space-y-1 rounded border border-zinc-200 p-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={group.category}
                        onChange={(e) => {
                          const next = [...draft.skills];
                          next[idx] = { ...next[idx], category: e.target.value };
                          setDraft({ ...draft, skills: next });
                        }}
                        className="flex-1 rounded border border-zinc-300 px-2 py-1 text-xs font-medium"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            skills: draft.skills.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-zinc-400 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={group.items.join(", ")}
                      onChange={(e) => {
                        const next = [...draft.skills];
                        next[idx] = {
                          ...next[idx],
                          items: e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        };
                        setDraft({ ...draft, skills: next });
                      }}
                      placeholder="Habilidades separadas por coma"
                      className="w-full rounded border border-zinc-300 px-2 py-1 text-xs"
                    />
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded border border-zinc-200 bg-white p-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-700">
                Educación, Idiomas y Hechos Verificados
              </h3>
              <div className="space-y-3 text-xs">
                <div>
                  <div className="mb-1 font-medium text-zinc-600">Educación</div>
                  {draft.education.map((edu, idx) => (
                    <div key={edu.id} className="mb-2 space-y-1.5 rounded border border-zinc-200 p-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={edu.degree}
                          onChange={(e) => {
                            const next = [...draft.education];
                            next[idx] = { ...next[idx], degree: e.target.value };
                            setDraft({ ...draft, education: next });
                          }}
                          placeholder="Carrera / Título"
                          className="rounded border border-zinc-300 px-2 py-1"
                        />
                        <input
                          type="text"
                          value={edu.institution}
                          onChange={(e) => {
                            const next = [...draft.education];
                            next[idx] = { ...next[idx], institution: e.target.value };
                            setDraft({ ...draft, education: next });
                          }}
                          placeholder="Institución"
                          className="rounded border border-zinc-300 px-2 py-1"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <input
                          type="text"
                          value={edu.status || ""}
                          onChange={(e) => {
                            const next = [...draft.education];
                            next[idx] = { ...next[idx], status: e.target.value };
                            setDraft({ ...draft, education: next });
                          }}
                          placeholder="Estatus (ej. Egresado / Titulado)"
                          className="rounded border border-zinc-300 px-2 py-1"
                        />
                        <input
                          type="text"
                          value={edu.statusDetail || ""}
                          onChange={(e) => {
                            const next = [...draft.education];
                            next[idx] = { ...next[idx], statusDetail: e.target.value || null };
                            setDraft({ ...draft, education: next });
                          }}
                          placeholder="Detalle opcional"
                          className="rounded border border-zinc-300 px-2 py-1"
                        />
                        <input
                          type="text"
                          value={[edu.startDate, edu.endDate].filter(Boolean).join(" - ")}
                          onChange={(e) => {
                            const parts = e.target.value.split("-").map((s) => s.trim());
                            const next = [...draft.education];
                            next[idx] = {
                              ...next[idx],
                              startDate: parts[0] || null,
                              endDate: parts[1] || null,
                            };
                            setDraft({ ...draft, education: next });
                          }}
                          placeholder="2021 - 2026"
                          className="rounded border border-zinc-300 px-2 py-1"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <div className="mb-1 font-medium text-zinc-600">Idiomas</div>
                  {draft.languages.map((lang, idx) => (
                    <div key={idx} className="mb-1.5 grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={lang.language}
                        onChange={(e) => {
                          const next = [...draft.languages];
                          next[idx] = { ...next[idx], language: e.target.value };
                          setDraft({ ...draft, languages: next });
                        }}
                        placeholder="Idioma"
                        className="rounded border border-zinc-300 px-2 py-1"
                      />
                      <input
                        type="text"
                        value={lang.level}
                        onChange={(e) => {
                          const next = [...draft.languages];
                          next[idx] = { ...next[idx], level: e.target.value };
                          setDraft({ ...draft, languages: next });
                        }}
                        placeholder="Nivel (ej. C1 – CELE)"
                        className="rounded border border-zinc-300 px-2 py-1"
                      />
                    </div>
                  ))}
                </div>

                {draft.verifiedFacts.length > 0 && (
                  <div>
                    <div className="mb-1 font-medium text-zinc-600">
                      Historial de hechos verificados ({draft.verifiedFacts.length})
                    </div>
                    <ul className="max-h-36 space-y-1 overflow-y-auto rounded border border-zinc-200 bg-zinc-50 p-2 text-[11px] text-zinc-700">
                      {draft.verifiedFacts.map((fact) => (
                        <li key={fact.id} className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-medium text-zinc-900">{fact.question}:</span>{" "}
                            {fact.answer}
                          </div>
                          <button
                            type="button"
                            title="Eliminar hecho desactualizado"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                verifiedFacts: draft.verifiedFacts.filter((f) => f.id !== fact.id),
                              })
                            }
                            className="shrink-0 text-zinc-400 hover:text-rose-700"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
