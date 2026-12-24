"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  GraduationCap,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { CVDocument } from "./CVDocument";
import { VacancyQA } from "@/components/shared/VacancyQA";
import { auditTailoredCv } from "@/lib/ats/auditCv";
import type { ActiveVacancyState } from "../phase3/Phase3Vacancy";
import {
  DEFAULT_PHOTO_LAYOUT,
  normalizePhotoLayout,
  type PhotoLayout,
  type TailoredCV,
} from "@/types/tailored-cv";
import type { MasterProfile } from "@/types/master-profile";

interface Phase4GeneratorProps {
  vacancy: ActiveVacancyState;
  photoUrl: string | null;
  onVacancyChange: (next: ActiveVacancyState) => void;
  onProfilePhotoUpdated?: (profile: MasterProfile) => void;
  onOpenInterviewPrep?: () => void;
  onBackToAnalysis: () => void;
  onHistoryRefresh: () => void;
}

export function Phase4Generator({
  vacancy,
  photoUrl,
  onVacancyChange,
  onProfilePhotoUpdated,
  onOpenInterviewPrep,
  onBackToAnalysis,
  onHistoryRefresh,
}: Phase4GeneratorProps) {
  const [overflows, setOverflows] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingDocx, setDownloadingDocx] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [reinforcing, setReinforcing] = useState(false);
  const [selectedExtraKeywords, setSelectedExtraKeywords] = useState<string[]>([]);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [sideTab, setSideTab] = useState<"audit" | "guide" | "qa">("audit");
  const [error, setError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const auditReport = useMemo(
    () => (vacancy.generatedCv ? auditTailoredCv(vacancy.generatedCv, vacancy.analysis) : null),
    [vacancy.generatedCv, vacancy.analysis]
  );

  if (!vacancy.generatedCv) {
    return (
      <div className="mx-auto max-w-3xl p-8 text-center">
        <p className="text-sm text-zinc-600">
          Todavía no se ha generado un CV para esta vacante. Completa el análisis en la Fase 3.
        </p>
        <button
          type="button"
          onClick={onBackToAnalysis}
          className="mt-3 rounded bg-zinc-950 px-4 py-2 text-xs font-medium text-white"
        >
          Volver a Fase 3
        </button>
      </div>
    );
  }

  const cv = vacancy.generatedCv;
  const guide = vacancy.applicationGuide;
  const photoLayout = normalizePhotoLayout(vacancy.photoLayout);

  const handleReplacePhoto = async (file: File | undefined) => {
    if (!file) return;
    setUploadingPhoto(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("photo", file);
      const res = await fetch("/api/cv/photo", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo cambiar la foto.");
      if (data.profile && onProfilePhotoUpdated) {
        onProfilePhotoUpdated(data.profile);
      }
      persistChanges({ includePhoto: true }, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al subir la foto.");
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  };

  const persistChanges = async (patch: Partial<ActiveVacancyState>, silent = false) => {
    const nextState = { ...vacancy, ...patch };
    onVacancyChange(nextState);

    if (!nextState.id) return;
    if (!silent) setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/history/${nextState.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          generatedCv: nextState.generatedCv,
          includePhoto: nextState.includePhoto,
          photoSize: nextState.photoSize,
          photoLayout: nextState.photoLayout,
          layoutDensity: nextState.layoutDensity,
        }),
      });
      if (!res.ok) throw new Error("No se pudieron guardar los cambios.");
      if (!silent) {
        setSavedNotice(true);
        setTimeout(() => setSavedNotice(false), 1800);
      }
      onHistoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar.");
    } finally {
      if (!silent) setSaving(false);
    }
  };

  const handlePhotoLayoutChange = (nextLayout: PhotoLayout, commit = false) => {
    if (commit) {
      persistChanges({ photoLayout: nextLayout }, true);
    } else {
      onVacancyChange({ ...vacancy, photoLayout: nextLayout });
    }
  };

  const handleRegenerateCV = async (targetLanguage?: "es" | "en") => {
    if (!vacancy.id) return;
    setRegenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/cv/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: vacancy.id,
          fitAnswers: vacancy.fitAnswers,
          saveNewFactsToMaster: false,
          targetLanguage: targetLanguage || cv.language || "auto",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo regenerar el CV.");

      onVacancyChange({
        ...vacancy,
        generatedCv: data.cv,
        applicationGuide: data.guide,
      });
      onHistoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al regenerar el CV.");
    } finally {
      setRegenerating(false);
    }
  };

  const handleReinforceCv = async () => {
    if (!vacancy.id) return;
    setReinforcing(true);
    setError(null);
    try {
      const res = await fetch("/api/cv/reinforce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: vacancy.id,
          cv,
          confirmedExtraKeywords: selectedExtraKeywords,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo reforzar el CV.");

      onVacancyChange({
        ...vacancy,
        generatedCv: data.cv,
        applicationGuide: data.guide || vacancy.applicationGuide,
      });
      setSelectedExtraKeywords([]);
      onHistoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al reforzar el CV.");
    } finally {
      setReinforcing(false);
    }
  };

  const toggleExtraKeyword = (kw: string) => {
    setSelectedExtraKeywords((prev) =>
      prev.includes(kw) ? prev.filter((k) => k !== kw) : [...prev, kw]
    );
  };

  const handleCvEdit = (updatedCv: TailoredCV) => {
    onVacancyChange({ ...vacancy, generatedCv: updatedCv });
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    setError(null);
    try {
      // Save latest edits quietly before generating PDF
      if (vacancy.id) {
        await fetch(`/api/history/${vacancy.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            generatedCv: cv,
            includePhoto: vacancy.includePhoto,
            photoSize: vacancy.photoSize,
            photoLayout,
            layoutDensity: vacancy.layoutDensity,
          }),
        }).catch(() => {});
      }

      const res = await fetch("/api/cv/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cv,
          company: vacancy.company,
          roleTitle: vacancy.roleTitle,
          photoUrl,
          includePhoto: vacancy.includePhoto,
          photoLayout,
          layoutDensity: vacancy.layoutDensity,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "No se pudo generar el PDF.");
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const safeName = `CV_${cv.header.fullName || "Candidato"}_${vacancy.company}_${vacancy.roleTitle}`
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9 _-]/g, "")
        .replace(/\s+/g, "_")
        .slice(0, 90);

      const link = document.createElement("a");
      link.href = url;
      link.download = `${safeName || "CV_Tailor_ATS"}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al descargar el PDF.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadDocx = async () => {
    setDownloadingDocx(true);
    setError(null);
    try {
      const res = await fetch("/api/cv/docx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cv,
          company: vacancy.company,
          roleTitle: vacancy.roleTitle,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "No se pudo generar el DOCX.");
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const safeName = `CV_${cv.header.fullName || "Candidato"}_${vacancy.company}_${vacancy.roleTitle}`
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9 _-]/g, "")
        .replace(/\s+/g, "_")
        .slice(0, 90);

      const link = document.createElement("a");
      link.href = url;
      link.download = `${safeName || "CV_Tailor_ATS"}.docx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al descargar el DOCX.");
    } finally {
      setDownloadingDocx(false);
    }
  };

  const handleCopyRecruiterMessage = async () => {
    if (!guide?.recruiterMessage) return;
    try {
      await navigator.clipboard.writeText(guide.recruiterMessage);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2000);
    } catch {
      setError("No se pudo copiar al portapapeles.");
    }
  };

  return (
    <div className="print-only-container p-5">
      {/* Main Toolbar (hidden on print) */}
      <div className="no-print mb-3 rounded border border-zinc-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Fase 4 de 4
              </span>
              <span className="text-zinc-300">|</span>
              <span className="text-xs font-semibold text-zinc-950">
                {vacancy.company} — {vacancy.roleTitle}
              </span>
            </div>
            <p className="text-[11px] text-zinc-500">
              Edita cualquier texto directamente en la hoja y arrastra o redimensiona tu foto
              libremente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Photo Toggle */}
            <label className="flex cursor-pointer items-center gap-1.5 rounded border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-800">
              <ImageIcon className="h-3.5 w-3.5 text-zinc-600" />
              <input
                type="checkbox"
                disabled={!photoUrl}
                checked={Boolean(vacancy.includePhoto && photoUrl)}
                onChange={(e) => persistChanges({ includePhoto: e.target.checked })}
                className="accent-zinc-950"
              />
              Foto
            </label>

            {/* Layout Density */}
            <div className="inline-flex rounded border border-zinc-200 bg-zinc-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => persistChanges({ layoutDensity: "standard" })}
                className={`rounded px-2 py-1 text-[11px] font-medium ${
                  vacancy.layoutDensity === "standard"
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                Estándar
              </button>
              <button
                type="button"
                onClick={() => persistChanges({ layoutDensity: "compact" })}
                className={`rounded px-2 py-1 text-[11px] font-medium ${
                  vacancy.layoutDensity === "compact"
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                Compacto
              </button>
            </div>

            {/* CV Language Switcher (ES / EN) */}
            <div
              title="Cambiar el idioma completo del CV (Español o Inglés)"
              className="inline-flex rounded border border-zinc-200 bg-zinc-50 p-0.5 text-xs"
            >
              <button
                type="button"
                disabled={regenerating}
                onClick={() => {
                  if (cv.language !== "es") handleRegenerateCV("es");
                }}
                className={`rounded px-2 py-1 text-[11px] font-medium disabled:opacity-50 ${
                  cv.language === "es"
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                ES
              </button>
              <button
                type="button"
                disabled={regenerating}
                onClick={() => {
                  if (cv.language !== "en") handleRegenerateCV("en");
                }}
                className={`rounded px-2 py-1 text-[11px] font-medium disabled:opacity-50 ${
                  cv.language === "en"
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                EN
              </button>
            </div>

            {/* Regenerate CV with full Harvard/XYZ prompt */}
            <button
              type="button"
              disabled={regenerating}
              onClick={() => handleRegenerateCV(cv.language)}
              title="Generar una nueva versión completa optimizada para 1 página"
              className="inline-flex items-center gap-1.5 rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
            >
              {regenerating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {regenerating ? "Generando..." : "Regenerar CV"}
            </button>

            {/* Save */}
            <button
              type="button"
              disabled={saving}
              onClick={() => persistChanges({})}
              className="inline-flex items-center gap-1.5 rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : savedNotice ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {savedNotice ? "Guardado" : "Guardar"}
            </button>

            {/* Prepare Interview Button */}
            {onOpenInterviewPrep && (
              <button
                type="button"
                onClick={onOpenInterviewPrep}
                title="Qué estudiar, palabras clave y guion STAR según este CV"
                className="inline-flex items-center gap-1.5 rounded border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-950 hover:bg-indigo-100"
              >
                <GraduationCap className="h-3.5 w-3.5" />
                Preparar entrevista
              </button>
            )}

            {/* Back to Phase 3 */}
            <button
              type="button"
              onClick={onBackToAnalysis}
              className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Vacante
            </button>

            {/* Direct DOCX Download */}
            <button
              type="button"
              disabled={downloadingDocx}
              onClick={handleDownloadDocx}
              title="Descargar en Word (.docx) de 1 columna puro para portales ATS"
              className="inline-flex items-center gap-1.5 rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
            >
              {downloadingDocx ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              DOCX
            </button>

            {/* Direct PDF Download */}
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded bg-zinc-950 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:bg-zinc-400"
            >
              {downloadingPdf ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Generando PDF...
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  Descargar PDF (ATS)
                </>
              )}
            </button>
          </div>
        </div>

        {/* Dedicated Interactive Photo Manipulation Bar */}
        {vacancy.includePhoto && photoUrl && (
          <div className="flex flex-wrap items-center gap-3 border-t border-zinc-200 bg-zinc-50 px-4 py-2 text-[11px] text-zinc-700">
            <span className="font-semibold text-zinc-900">Foto:</span>

            {/* Placement mode: Integrated Header (clean above line) vs Free Drag */}
            <div className="inline-flex rounded border border-zinc-300 bg-white p-0.5">
              <button
                type="button"
                onClick={() =>
                  persistChanges(
                    { photoLayout: { ...photoLayout, placement: "header" } },
                    true
                  )
                }
                className={`rounded px-2 py-0.5 font-medium ${
                  photoLayout.placement === "header"
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:bg-zinc-100"
                }`}
              >
                Encabezado (alineada)
              </button>
              <button
                type="button"
                onClick={() =>
                  persistChanges(
                    { photoLayout: { ...photoLayout, placement: "free" } },
                    true
                  )
                }
                className={`rounded px-2 py-0.5 font-medium ${
                  photoLayout.placement === "free"
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:bg-zinc-100"
                }`}
              >
                Libre (arrastrar)
              </button>
            </div>

            {/* Shape selector */}
            <div className="inline-flex rounded border border-zinc-300 bg-white p-0.5">
              {(
                [
                  { id: "rect", label: "Rect." },
                  { id: "rounded", label: "Suave" },
                  { id: "circle", label: "Círculo" },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    const next: PhotoLayout = {
                      ...photoLayout,
                      shape: s.id,
                      height:
                        s.id === "circle"
                          ? photoLayout.width
                          : Math.round(photoLayout.width * 1.2),
                    };
                    persistChanges({ photoLayout: next }, true);
                  }}
                  className={`rounded px-1.5 py-0.5 ${
                    photoLayout.shape === s.id
                      ? "bg-zinc-950 text-white"
                      : "text-zinc-600 hover:bg-zinc-100"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Size slider */}
            <label className="flex items-center gap-1.5">
              <span>Tamaño</span>
              <input
                type="range"
                min={50}
                max={120}
                value={photoLayout.width}
                onChange={(e) => {
                  const w = Number(e.target.value);
                  const ratio =
                    photoLayout.shape === "circle"
                      ? 1
                      : photoLayout.height / Math.max(1, photoLayout.width);
                  handlePhotoLayoutChange(
                    { ...photoLayout, width: w, height: Math.round(w * ratio) },
                    false
                  );
                }}
                onMouseUp={() => persistChanges({ photoLayout }, true)}
                onTouchEnd={() => persistChanges({ photoLayout }, true)}
                className="w-20 accent-zinc-950"
              />
            </label>

            {/* Vertical framing slider */}
            <label className="flex items-center gap-1.5">
              <span>Encuadre</span>
              <input
                type="range"
                min={0}
                max={100}
                value={photoLayout.objectPosY}
                onChange={(e) =>
                  handlePhotoLayoutChange(
                    { ...photoLayout, objectPosY: Number(e.target.value) },
                    false
                  )
                }
                onMouseUp={() => persistChanges({ photoLayout }, true)}
                onTouchEnd={() => persistChanges({ photoLayout }, true)}
                className="w-16 accent-zinc-950"
              />
            </label>

            {/* Border toggle */}
            <label className="flex cursor-pointer items-center gap-1">
              <input
                type="checkbox"
                checked={photoLayout.border}
                onChange={(e) =>
                  persistChanges(
                    { photoLayout: { ...photoLayout, border: e.target.checked } },
                    true
                  )
                }
                className="accent-zinc-950"
              />
              <span>Marco</span>
            </label>

            {/* Change Photo */}
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => photoInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2 py-0.5 text-zinc-800 hover:bg-zinc-100"
            >
              <Camera className="h-3 w-3" />
              {uploadingPhoto ? "Subiendo..." : "Cambiar foto"}
            </button>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleReplacePhoto(e.target.files?.[0])}
            />

            {/* Reset */}
            <button
              type="button"
              onClick={() => persistChanges({ photoLayout: DEFAULT_PHOTO_LAYOUT }, true)}
              className="ml-auto inline-flex items-center gap-1 text-zinc-600 hover:text-zinc-950"
            >
              <RotateCcw className="h-3 w-3" />
              Restablecer
            </button>
          </div>
        )}
      </div>

      {/* Warnings */}
      {error && (
        <div className="no-print mb-3 rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900">
          {error}
        </div>
      )}

      {overflows && (
        <div className="no-print mb-3 flex items-center justify-between gap-2 rounded border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              El contenido excede ligeramente 1 página tamaño Carta. Activa el modo{" "}
              <strong>Compacto</strong> o recorta un bullet para garantizar 1 sola página en PDF.
            </span>
          </div>
          {vacancy.layoutDensity !== "compact" && (
            <button
              type="button"
              onClick={() => persistChanges({ layoutDensity: "compact" })}
              className="shrink-0 rounded bg-amber-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-amber-800"
            >
              Cambiar a Compacto
            </button>
          )}
        </div>
      )}

      {/* Main Split: Live Editable CV + Application Guide */}
      <div className="print-only-container flex flex-col gap-5 xl:flex-row xl:items-start">
        {/* Printable Sheet Wrapper */}
        <div className="print-only-container flex-1 overflow-x-auto">
          <CVDocument
            cv={cv}
            photoUrl={photoUrl}
            includePhoto={vacancy.includePhoto}
            photoLayout={photoLayout}
            layoutDensity={vacancy.layoutDensity}
            onChange={handleCvEdit}
            onPhotoLayoutChange={handlePhotoLayoutChange}
            onOverflowChange={(isOver) => setOverflows(isOver)}
          />
        </div>

        {/* Right Panel: Live ATS Auditor, Guide & Vacancy Q&A Tabs (hidden on print) */}
        <aside className="no-print w-full shrink-0 space-y-3 xl:w-96">
          <div className="grid grid-cols-3 rounded border border-zinc-200 bg-white p-1 text-[11px]">
            <button
              type="button"
              onClick={() => setSideTab("audit")}
              className={`rounded px-2 py-1.5 font-medium ${
                sideTab === "audit"
                  ? "bg-zinc-950 text-white"
                  : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              ATS {auditReport && auditReport.totalVacancyKeywords > 0 ? `${auditReport.keywordCoverage}%` : ""}
            </button>
            <button
              type="button"
              onClick={() => setSideTab("guide")}
              className={`rounded px-2 py-1.5 font-medium ${
                sideTab === "guide"
                  ? "bg-zinc-950 text-white"
                  : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              Guía
            </button>
            <button
              type="button"
              onClick={() => setSideTab("qa")}
              className={`rounded px-2 py-1.5 font-medium ${
                sideTab === "qa"
                  ? "bg-zinc-950 text-white"
                  : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              Preguntas ({vacancy.chatHistory.filter((m) => m.role === "user").length})
            </button>
          </div>

          {sideTab === "audit" && auditReport && (
            <div className="space-y-3">
              {/* Live ATS Coverage Score + Reinforce CTA */}
              <div className="rounded border border-zinc-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-zinc-800" />
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-800">
                      Auditor ATS en vivo
                    </h3>
                  </div>
                  <span className="text-[11px] text-zinc-500">
                    {auditReport.wordCount} palabras
                  </span>
                </div>

                {auditReport.totalVacancyKeywords > 0 && (
                  <div className="mt-2.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-zinc-600">
                        Cobertura de keywords en este CV
                      </span>
                      <span className="text-xl font-bold text-zinc-950">
                        {auditReport.keywordCoverage}%
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                      <div
                        className="h-full bg-zinc-950 transition-all"
                        style={{ width: `${auditReport.keywordCoverage}%` }}
                      />
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={reinforcing}
                  onClick={handleReinforceCv}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded bg-zinc-950 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:bg-zinc-400"
                >
                  {reinforcing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Reforzando bullets y formato ATS...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      {selectedExtraKeywords.length > 0
                        ? `Reforzar CV (+${selectedExtraKeywords.length} keywords confirmadas)`
                        : "Reforzar bullets, negritas y fechas ATS"}
                    </>
                  )}
                </button>
              </div>

              {/* 6-Point Automated ATS Quality Checklist */}
              <div className="rounded border border-zinc-200 bg-white p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                  Checklist anti-descarte
                </h3>
                <ul className="mt-2.5 space-y-2 text-xs">
                  {auditReport.checks.map((chk) => (
                    <li key={chk.id} className="flex items-start gap-2">
                      {chk.status === "pass" ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      )}
                      <div>
                        <div className="font-semibold text-zinc-900">{chk.label}</div>
                        <div className="text-[11px] text-zinc-600">{chk.detail}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Software Requested by Vacancy (quick check + integrate) */}
              {(auditReport.softwarePresent.length > 0 || auditReport.softwareAbsent.length > 0) && (
                <div className="rounded border border-zinc-200 bg-white p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                    Software solicitado ({auditReport.softwarePresent.length}/
                    {auditReport.softwarePresent.length + auditReport.softwareAbsent.length})
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {auditReport.softwarePresent.map((sw, idx) => (
                      <span
                        key={`sw-p-${sw}-${idx}`}
                        className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-950"
                      >
                        ✓ {sw}
                      </span>
                    ))}
                    {auditReport.softwareAbsent.map((sw, idx) => {
                      const checked = selectedExtraKeywords.includes(sw.name);
                      return (
                        <button
                          key={`sw-a-${sw.name}-${idx}`}
                          type="button"
                          onClick={() => toggleExtraKeyword(sw.name)}
                          className={`rounded border px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                            checked
                              ? "border-zinc-950 bg-zinc-950 text-white"
                              : sw.importance === "obligatorio"
                                ? "border-rose-200 bg-rose-50 text-rose-950 hover:border-rose-400"
                                : "border-amber-200 bg-amber-50 text-amber-950 hover:border-amber-400"
                          }`}
                        >
                          {checked ? "+ " : ""}
                          {sw.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Absent Keywords (User can check ONLY real ones to weave in) */}
              {auditReport.absentKeywords.length > 0 && (
                <div className="rounded border border-zinc-200 bg-white p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                    Keywords de la vacante aún ausentes ({auditReport.absentKeywords.length})
                  </h3>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    Marca SOLO las que sí manejas realmente y haz clic en{" "}
                    <strong>Reforzar CV</strong> para integrarlas con evidencia real.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {auditReport.absentKeywords.map((kw, idx) => {
                      const checked = selectedExtraKeywords.includes(kw.keyword);
                      return (
                        <button
                          key={`${kw.keyword}-${idx}`}
                          type="button"
                          onClick={() => toggleExtraKeyword(kw.keyword)}
                          className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                            checked
                              ? "border-zinc-950 bg-zinc-950 text-white"
                              : kw.importance === "alta"
                                ? "border-rose-200 bg-rose-50 text-rose-950 hover:border-rose-400"
                                : "border-amber-200 bg-amber-50 text-amber-950 hover:border-amber-400"
                          }`}
                        >
                          {checked ? "+ " : ""}
                          {kw.keyword}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Present Keywords */}
              {auditReport.presentKeywords.length > 0 && (
                <div className="rounded border border-zinc-200 bg-white p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                    Keywords ya presentes en el CV ({auditReport.presentKeywords.length})
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {auditReport.presentKeywords.map((kw, idx) => (
                      <span
                        key={`${kw.keyword}-${idx}`}
                        className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] text-emerald-950"
                      >
                        {kw.keyword}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {sideTab === "qa" && vacancy.id && (
            <VacancyQA
              applicationId={vacancy.id}
              company={vacancy.company}
              roleTitle={vacancy.roleTitle}
              messages={vacancy.chatHistory}
              onMessagesChange={(msgs) => onVacancyChange({ ...vacancy, chatHistory: msgs })}
              compactHeight
            />
          )}

          {sideTab === "guide" && guide && (
            <div className="space-y-4">
              {/* Concrete Tips */}
              <div className="rounded border border-zinc-200 bg-white p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                  Recomendaciones para {vacancy.company}
                </h3>
                <ul className="mt-2.5 space-y-2 text-xs text-zinc-800">
                  {guide.tips.map((tip, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded bg-zinc-950 text-[10px] font-semibold text-white">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Gap Strategies */}
              {guide.gapStrategies.length > 0 && (
                <div className="rounded border border-zinc-200 bg-white p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                    Cómo responder ante brechas
                  </h3>
                  <div className="mt-2.5 space-y-2.5 text-xs">
                    {guide.gapStrategies.map((item, idx) => (
                      <div key={idx} className="rounded border border-zinc-200 bg-zinc-50 p-2.5">
                        <div className="font-semibold text-zinc-950">{item.gap}</div>
                        <p className="mt-1 text-zinc-700">{item.howToAddress}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recruiter Message */}
              <div className="rounded border border-zinc-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                    Mensaje para reclutador
                  </h3>
                  <button
                    type="button"
                    onClick={handleCopyRecruiterMessage}
                    className="inline-flex items-center gap-1 rounded border border-zinc-300 px-2 py-0.5 text-[11px] font-medium text-zinc-800 hover:bg-zinc-50"
                  >
                    {copiedMsg ? (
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
                <p className="mt-2 whitespace-pre-wrap rounded border border-zinc-200 bg-zinc-50 p-2.5 text-xs leading-relaxed text-zinc-800">
                  {guide.recruiterMessage}
                </p>
              </div>

              {/* Integrated Keywords */}
              {guide.keywordsIntegrated.length > 0 && (
                <div className="rounded border border-zinc-200 bg-white p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                    Keywords ATS integradas ({guide.keywordsIntegrated.length})
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {guide.keywordsIntegrated.map((kw, idx) => (
                      <span
                        key={`${kw}-${idx}`}
                        className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] text-zinc-800"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
