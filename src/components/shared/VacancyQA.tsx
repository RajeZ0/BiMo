"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Loader2, MessageSquareText, Send, Trash2 } from "lucide-react";
import type { VacancyChatMessage } from "@/types/vacancy";

interface VacancyQAProps {
  applicationId: string;
  company: string;
  roleTitle: string;
  messages: VacancyChatMessage[];
  onMessagesChange: (messages: VacancyChatMessage[]) => void;
  compactHeight?: boolean;
}

const QUICK_PROMPTS = [
  "¿Por qué quieres trabajar en esta empresa y puesto?",
  "Redacta una presentación personal de 60 segundos para esta vacante.",
  "¿Cómo respondo de forma honesta si me preguntan por mi mayor brecha en este puesto?",
  "Dame 3 preguntas inteligentes para hacerle al entrevistador al final.",
];

export function VacancyQA({
  applicationId,
  company,
  roleTitle,
  messages,
  onMessagesChange,
  compactHeight = false,
}: VacancyQAProps) {
  const [input, setInput] = useState("");
  const [lang, setLang] = useState<"auto" | "es" | "en">("auto");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const listEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, loading]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setError(null);
    setInput("");

    try {
      const res = await fetch("/api/vacancy/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId,
          message: trimmed,
          responseLanguage: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo obtener respuesta.");
      onMessagesChange(data.messages || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al consultar el asistente.");
      setInput(trimmed);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = async () => {
    if (messages.length === 0) return;
    try {
      await fetch(`/api/vacancy/chat?applicationId=${encodeURIComponent(applicationId)}`, {
        method: "DELETE",
      });
      onMessagesChange([]);
    } catch {
      setError("No se pudo limpiar la conversación.");
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex flex-col rounded border border-zinc-200 bg-white">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <MessageSquareText className="h-3.5 w-3.5 shrink-0 text-zinc-700" />
            <h3 className="truncate text-xs font-semibold uppercase tracking-wider text-zinc-800">
              Preguntas sobre la vacante
            </h3>
          </div>
          <p className="truncate text-[11px] text-zinc-500">
            {company} — {roleTitle}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div className="inline-flex rounded border border-zinc-200 bg-zinc-50 p-0.5 text-[10px]">
            {(
              [
                { id: "auto", label: "Auto" },
                { id: "es", label: "ES" },
                { id: "en", label: "EN" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLang(opt.id)}
                className={`rounded px-1.5 py-0.5 font-medium ${
                  lang === opt.id
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              title="Limpiar historial de preguntas"
              onClick={handleClear}
              className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-rose-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Messages area */}
      <div
        className={`flex-1 space-y-2.5 overflow-y-auto p-3.5 ${
          compactHeight ? "max-h-[480px] min-h-[260px]" : "max-h-[380px] min-h-[180px]"
        }`}
      >
        {messages.length === 0 ? (
          <div className="space-y-2.5">
            <p className="text-xs text-zinc-600">
              Pega cualquier pregunta que te hagan en el formulario de la vacante (LinkedIn,
              Workday, OCC) o en entrevista. Responderé usando únicamente tu Perfil Maestro real y
              el contexto de <strong>{company}</strong>.
            </p>
            <div className="space-y-1.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Consultas rápidas
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={loading}
                    onClick={() => sendMessage(q)}
                    className="rounded border border-zinc-200 bg-zinc-50 px-2 py-1 text-left text-[11px] text-zinc-700 transition-colors hover:border-zinc-400 hover:bg-zinc-100 disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded border p-2.5 text-xs ${
                msg.role === "user"
                  ? "ml-6 border-zinc-900 bg-zinc-950 text-white"
                  : "mr-2 border-zinc-200 bg-zinc-50 text-zinc-900"
              }`}
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wider ${
                    msg.role === "user" ? "text-zinc-400" : "text-zinc-500"
                  }`}
                >
                  {msg.role === "user" ? "Tu pregunta" : "Respuesta sugerida"}
                </span>

                {msg.role === "assistant" && (
                  <button
                    type="button"
                    onClick={() => handleCopy(msg.id, msg.content)}
                    className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 hover:bg-zinc-100"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check className="h-2.5 w-2.5 text-emerald-700" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-2.5 w-2.5" />
                        Copiar
                      </>
                    )}
                  </button>
                )}
              </div>
              <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-center gap-2 rounded border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-900" />
            Redactando respuesta basada en tu Perfil Maestro...
          </div>
        )}

        <div ref={listEndRef} />
      </div>

      {error && (
        <div className="mx-3.5 mb-2 rounded border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-900">
          {error}
        </div>
      )}

      {/* Input form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="border-t border-zinc-200 p-2.5"
      >
        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage(input);
              }
            }}
            placeholder="Pega una pregunta de la vacante o pregunta cómo responder algo... (Enter para enviar)"
            className="flex-1 resize-none rounded border border-zinc-300 px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded bg-zinc-950 px-3 text-xs font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-300"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>
    </div>
  );
}
