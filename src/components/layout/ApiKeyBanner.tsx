"use client";

import { AlertTriangle } from "lucide-react";

interface ApiKeyBannerProps {
  configured: boolean;
  model: string;
}

export function ApiKeyBanner({ configured, model }: ApiKeyBannerProps) {
  if (configured) return null;

  return (
    <div className="no-print border-b border-amber-300 bg-amber-50 px-5 py-2 text-xs text-amber-950">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
        <p>
          <strong>Falta configurar GEMINI_API_KEY:</strong> agrega tu clave en{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">.env.local</code>{" "}
          (modelo actual:{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">{model}</code>) y
          reinicia el servidor para habilitar el análisis con IA.
        </p>
      </div>
    </div>
  );
}
