import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CV Tailor — Optimización de Currículums para ATS",
  description:
    "Crea currículums personalizados en formato ATS / Harvard a partir de tu Perfil Maestro y vacantes reales.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-zinc-50 text-zinc-950 antialiased">{children}</body>
    </html>
  );
}
