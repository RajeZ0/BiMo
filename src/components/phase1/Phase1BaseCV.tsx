"use client";

import { useRef, useState } from "react";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { BaseDocumentSummary, MasterProfile } from "@/types/master-profile";

interface Phase1BaseCVProps {
  profile: MasterProfile | null;
  documents: BaseDocumentSummary[];
  onProfileUpdated: (profile: MasterProfile, documents: BaseDocumentSummary[]) => void;
  onDocumentsChanged: () => void;
  onNextPhase: () => void;
}

export function Phase1BaseCV({
  profile,
  documents,
  onProfileUpdated,
  onDocumentsChanged,
  onNextPhase,
}: Phase1BaseCVProps) {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [rawText, setRawText] = useState("");
  const [sourceName, setSourceName] = useState("CV Manual");
  const [mode, setMode] = useState<"merge" | "replace">(profile ? "merge" : "replace");
  const [loading, setLoading] = useState(false);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const handleFilesAdded = (fileList: FileList | null) => {
    if (!fileList) return;
    const incoming = Array.from(fileList).filter((f) =>
      /\.(pdf|docx|txt|md)$/i.test(f.name)
    );
    if (incoming.length === 0) {
      setError("Solo se admiten archivos PDF, DOCX o TXT.");
      return;
    }
    setError(null);
    setSelectedFiles((prev) => [...prev, ...incoming]);
  };

  const handleRemoveQueuedFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleParseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFiles.length === 0 && !rawText.trim()) {
      setError("Agrega al menos un archivo PDF/DOCX o pega el texto de tu CV.");
      return;
    }

    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const formData = new FormData();
      selectedFiles.forEach((file) => formData.append("files", file));
      if (rawText.trim()) {
        formData.append("rawText", rawText.trim());
        formData.append("sourceName", sourceName.trim() || "CV Manual");
      }
      formData.append("mode", profile ? mode : "replace");

      const res = await fetch("/api/cv/parse", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo procesar el CV.");
      }

      onProfileUpdated(data.profile, data.documents);
      setSelectedFiles([]);
      setRawText("");

      const photoNote =
        data.extractedPhotos && data.extractedPhotos.length > 0
          ? " Se extrajo automáticamente la foto de perfil del documento."
          : "";
      setSuccessMsg(
        `CV estructurado correctamente en el Perfil Maestro.${photoNote}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado al analizar el CV.");
    } finally {
      setLoading(false);
    }
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setPhotoLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("photo", file);
      const res = await fetch("/api/cv/photo", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo subir la foto.");
      }
      onProfileUpdated(data.profile, documents);
      setSuccessMsg("Foto de perfil actualizada correctamente.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al subir la foto.");
    } finally {
      setPhotoLoading(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  };

  const handlePhotoDelete = async () => {
    setPhotoLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/cv/photo", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al eliminar la foto.");
      if (data.profile) {
        onProfileUpdated(data.profile, documents);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al eliminar la foto.");
    } finally {
      setPhotoLoading(false);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    try {
      await fetch(`/api/profile?documentId=${encodeURIComponent(docId)}`, {
        method: "DELETE",
      });
      onDocumentsChanged();
    } catch {
      setError("No se pudo eliminar el documento.");
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-zinc-200 pb-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Fase 1 de 4
          </span>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-950">
            Carga de CV Base (uno o múltiples archivos)
          </h2>
          <p className="text-xs text-zinc-600">
            Sube uno o varios CVs en PDF/DOCX o pega el texto. La IA extrae texto, foto de perfil y
            fusiona toda tu trayectoria sin duplicar datos.
          </p>
        </div>

        {profile && (
          <button
            type="button"
            onClick={onNextPhase}
            className="inline-flex items-center gap-1.5 rounded bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800"
          >
            Continuar a Fase 2
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {error && (
        <div className="rounded border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Main Upload + Paste Form */}
        <form
          onSubmit={handleParseSubmit}
          className="space-y-4 rounded border border-zinc-200 bg-white p-4 lg:col-span-2"
        >
          {/* Dropzone */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-900">
              Archivos de CV (PDF, DOCX o TXT — puedes subir más de uno)
            </label>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleFilesAdded(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded border-2 border-dashed p-5 text-center transition-colors ${
                dragActive
                  ? "border-zinc-950 bg-zinc-50"
                  : "border-zinc-300 bg-zinc-50/50 hover:border-zinc-500"
              }`}
            >
              <Upload className="mx-auto mb-2 h-5 w-5 text-zinc-500" />
              <p className="text-xs font-medium text-zinc-800">
                Arrastra uno o varios CVs aquí o haz clic para seleccionar
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Se extraerá el texto y automáticamente la fotografía incrustada si existe
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.docx,.txt,.md"
                className="hidden"
                onChange={(e) => {
                  handleFilesAdded(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>

            {selectedFiles.length > 0 && (
              <ul className="mt-2 space-y-1">
                {selectedFiles.map((file, idx) => (
                  <li
                    key={`${file.name}-${idx}`}
                    className="flex items-center justify-between rounded border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
                      <span className="truncate font-medium text-zinc-900">{file.name}</span>
                      <span className="shrink-0 text-[11px] text-zinc-500">
                        ({(file.size / 1024).toFixed(0)} KB)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveQueuedFile(idx)}
                      className="text-zinc-400 hover:text-zinc-900"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Manual Text Input */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="raw-cv-text" className="text-xs font-semibold text-zinc-900">
                O pega el texto de un CV manualmente
              </label>
              <input
                type="text"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                placeholder="Etiqueta (ej. CV Soporte TI)"
                className="w-44 rounded border border-zinc-300 px-2 py-0.5 text-[11px] text-zinc-800 focus:border-zinc-900 focus:outline-none"
              />
            </div>
            <textarea
              id="raw-cv-text"
              rows={6}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Pega aquí el contenido completo de tu currículum si prefieres texto directo o si deseas complementar los archivos subidos..."
              className="w-full rounded border border-zinc-300 p-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          {/* Merge vs Replace */}
          {profile && (
            <div className="flex flex-wrap items-center gap-4 rounded border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs">
              <span className="font-semibold text-zinc-700">Modo de carga:</span>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="parse-mode"
                  checked={mode === "merge"}
                  onChange={() => setMode("merge")}
                  className="accent-zinc-950"
                />
                <span>Fusionar con Perfil Maestro actual (recomendado para múltiples CVs)</span>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="parse-mode"
                  checked={mode === "replace"}
                  onChange={() => setMode("replace")}
                  className="accent-zinc-950"
                />
                <span>Reemplazar todo</span>
              </label>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="submit"
              disabled={loading || (selectedFiles.length === 0 && !rawText.trim())}
              className="inline-flex items-center gap-2 rounded bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-300"
            >
              {loading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Analizando y estructurando...
                </>
              ) : (
                <>
                  {profile && mode === "merge"
                    ? "Procesar y fusionar al Perfil Maestro"
                    : "Analizar y estructurar CV Base"}
                </>
              )}
            </button>
          </div>
        </form>

        {/* Right Column: Profile Photo + Uploaded Source Docs */}
        <div className="space-y-4">
          {/* Photo Management Card */}
          <div className="rounded border border-zinc-200 bg-white p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
              Foto de Perfil
            </h3>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Se extrae automáticamente del PDF/DOCX o puedes cargarla manualmente. En Fase 4 podrás
              activarla o desactivarla sobre la esquina del CV sin mover el texto.
            </p>

            <div className="mt-3 flex items-center gap-3">
              {profile?.basics.photo.url ? (
                <img
                  src={profile.basics.photo.url}
                  alt="Foto de perfil del CV"
                  className="h-20 w-16 shrink-0 rounded border border-zinc-300 object-cover"
                />
              ) : (
                <div className="flex h-20 w-16 shrink-0 flex-col items-center justify-center rounded border border-dashed border-zinc-300 bg-zinc-50 text-zinc-400">
                  <Camera className="h-4 w-4" />
                  <span className="mt-1 text-[10px]">Sin foto</span>
                </div>
              )}

              <div className="flex flex-1 flex-col gap-1.5">
                <button
                  type="button"
                  disabled={photoLoading}
                  onClick={() => photoInputRef.current?.click()}
                  className="rounded border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
                >
                  {photoLoading
                    ? "Guardando..."
                    : profile?.basics.photo.url
                      ? "Cambiar foto"
                      : "Subir foto"}
                </button>
                {profile?.basics.photo.url && (
                  <button
                    type="button"
                    disabled={photoLoading}
                    onClick={handlePhotoDelete}
                    className="rounded border border-zinc-200 px-2.5 py-1 text-[11px] text-zinc-600 hover:border-rose-300 hover:text-rose-700"
                  >
                    Quitar foto
                  </button>
                )}
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                />
              </div>
            </div>
          </div>

          {/* Uploaded Base Documents */}
          <div className="rounded border border-zinc-200 bg-white p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
              CVs Base Cargados ({documents.length})
            </h3>
            {documents.length === 0 ? (
              <p className="mt-2 text-xs text-zinc-500">
                Todavía no has cargado ningún CV base.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {documents.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-start justify-between gap-2 rounded border border-zinc-200 bg-zinc-50 px-2.5 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-zinc-900">
                        {doc.fileName}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[10px] uppercase text-zinc-500">
                        <span>{doc.fileType}</span>
                        {doc.extractedPhoto && (
                          <span className="rounded bg-zinc-200 px-1 py-0.5 text-zinc-800">
                            Con foto extraída
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      title="Eliminar registro"
                      onClick={() => handleDeleteDocument(doc.id)}
                      className="text-zinc-400 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Parsed Summary Preview */}
      {profile && (
        <div className="rounded border border-zinc-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-2.5">
            <div>
              <h3 className="text-sm font-semibold text-zinc-950">
                Resumen del Perfil Base Extraído
              </h3>
              <p className="text-xs text-zinc-500">
                {profile.basics.fullName} — {profile.experiences.length} experiencias,{" "}
                {profile.projects.length} proyectos, {profile.education.length} formación,{" "}
                {profile.skills.length} grupos de habilidades
              </p>
            </div>
            <button
              type="button"
              onClick={onNextPhase}
              className="inline-flex items-center gap-1.5 rounded bg-zinc-950 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
            >
              Ir a Entrevista de Enriquecimiento (Fase 2)
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 text-xs md:grid-cols-3">
            <div>
              <div className="font-semibold text-zinc-700">Contacto</div>
              <div className="mt-1 space-y-0.5 text-zinc-600">
                <div>{profile.basics.email || "Sin correo"}</div>
                <div>{profile.basics.phone || "Sin teléfono"}</div>
                <div>
                  {[
                    profile.basics.location.city,
                    profile.basics.location.state,
                    profile.basics.location.country,
                  ]
                    .filter(Boolean)
                    .join(", ") || "Sin ubicación"}
                </div>
              </div>
            </div>
            <div>
              <div className="font-semibold text-zinc-700">Experiencias detectadas</div>
              <ul className="mt-1 space-y-0.5 text-zinc-600">
                {profile.experiences.slice(0, 5).map((exp) => (
                  <li key={exp.id} className="truncate">
                    <span className="font-medium text-zinc-900">{exp.company}</span> — {exp.role}
                    {!exp.startDate && (
                      <span className="ml-1 text-[10px] text-amber-700">(sin fecha)</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-semibold text-zinc-700">Habilidades principales</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {profile.skills
                  .flatMap((s) => s.items)
                  .slice(0, 12)
                  .map((skill, i) => (
                    <span
                      key={`${skill}-${i}`}
                      className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] text-zinc-800"
                    >
                      {skill}
                    </span>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
