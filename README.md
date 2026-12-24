# CV Tailor

[![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Prisma](https://img.shields.io/badge/Prisma-6.6-2D3748?style=flat-square&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![SQLite](https://img.shields.io/badge/SQLite-Local_DB-003B57?style=flat-square&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Google Gemini](https://img.shields.io/badge/Google_Gemini-API-4285F4?style=flat-square&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![Estado](https://img.shields.io/badge/Estado-Activo-16A34A?style=flat-square)](#)
[![Licencia](https://img.shields.io/badge/Licencia-MIT-0F172A?style=flat-square)](#licencia-y-autor)

**CV Tailor** es una aplicación web full-stack orientada a la generación, auditoría y gestión integral de currículums optimizados para sistemas ATS (Applicant Tracking Systems) y reclutadores técnicos. A partir de uno o varios CVs base y vacantes reales, consolida un Perfil Maestro verificado sin alucinaciones, genera documentos de una página en PDF/DOCX con texto real seleccionable y provee un entorno completo de búsqueda de vacantes, seguimiento de postulaciones y preparación técnica para entrevistas.

---

## Tabla de Contenidos

1. [Arquitectura y Características Principales](#arquitectura-y-características-principales)
2. [Stack Tecnológico](#stack-tecnológico)
3. [Requisitos Previos](#requisitos-previos)
4. [Instalación y Configuración Local](#instalación-y-configuración-local)
5. [Uso y Ejemplos](#uso-y-ejemplos)
6. [Estructura del Proyecto](#estructura-del-proyecto)
7. [Despliegue](#despliegue)
8. [Licencia y Autor](#licencia-y-autor)

---

## Arquitectura y Características Principales

El sistema opera sobre una arquitectura monolítica modular en Next.js (App Router) que combina extracción documental local, salidas JSON estructuradas mediante la API de Google Gemini con cadena automática de respaldo entre modelos, persistencia relacional en SQLite con Prisma y generación binaria directa de archivos PDF y DOCX.

### Capacidades Clave

- **Fase 1 — Ingesta Multi-CV y Extracción de Imagen:** Procesamiento local de múltiples archivos PDF (`unpdf` + `pdf-lib`) y DOCX (`mammoth` + `jszip`) o texto plano, extrayendo tanto la estructura curricular como fotografías embebidas en el documento original.
- **Fase 2 — Perfil Maestro y Fusión No Destructiva:** Entrevista interactiva de enriquecimiento, importación multimodal de certificaciones/constancias desde imagen o PDF, y consolidación mediante `mergeMasterProfilesSafely` para impedir pérdida de experiencias, proyectos o hechos verificados.
- **Fase 3 — Análisis ATS de Vacantes:** Extracción de vacantes desde URL (`cheerio`) con respaldo manual, cálculo de puntaje de coincidencia desglosado, lista interactiva de software obligatorio y preguntas quirúrgicas de ajuste vinculadas a experiencias reales.
- **Fase 4 — Generación ATS, Auditoría y Exportación Nativa:**
  - Redacción en español o inglés bajo arquitectura de una columna, patrón visual F y fórmula Google XYZ, con cero alucinaciones sobre el Perfil Maestro.
  - Auditoría ATS en tiempo real (cobertura de palabras clave, software obligatorio y lista de control anti-descarte) con refuerzo automático en un clic.
  - Exportación nativa en **PDF de texto seleccionable** (`pdf-lib`, autoajuste a 1 página tamaño Carta y posicionamiento preciso de fotografía) y **DOCX** (`jszip` OpenXML).
- **Explorador de Vacantes y Radar por Carrera:** Consulta de vacantes activas por zona geográfica/modalidad y ranking de afinidad contra el Perfil Maestro.
- **Gestor de Postulaciones (Application Tracker):** Tablero de métricas, filtros por estado, notas de seguimiento, actualización inline persistida en SQLite y exportación a CSV.
- **Módulo de Preparación de Entrevistas y Generación de 3 PDFs Especializados:**
  - Kit adaptado por etapa (`pre_entrevista`, `primera_entrevista`, `tecnica`, `ingles`) cruzando la vacante con el CV enviado.
  - Profundización por tema con framework operativo, caso práctico simulado, flashcards interactivas y constructor paso a paso de narrativa en primera persona (`STAR` + preguntas aclaratorias).
  - Exportación independiente en PDF para: **Guía de Estudio Completa**, **Cuadernillo de Casos Simulados + Conexión CV + Flashcards** y **Guía de Presentación y Guion de Entrevista (1ª persona)**.
- **Asistente Contextual por Vacante:** Chat persistente por postulación para resolver dudas sobre requisitos, brechas o preparación.
- **Lanzador Nativo de Escritorio (Windows):** Compilación opcional de `CV Tailor.exe` en C# para iniciar el servidor local, abrir el navegador automáticamente y gestionar el proceso desde la bandeja del sistema.

### Diagrama de Arquitectura

```mermaid
flowchart LR
    UI["Frontend (Next.js App Router + React 19)"] --> API["Route Handlers (Next.js API)"]
    API --> PARSER["Parsers Locales (unpdf, pdf-lib, mammoth, cheerio)"]
    API --> AI["Cliente Gemini (@google/genai + Fallback Chain)"]
    API --> MERGE["Motor de Fusión Segura y Auditoría ATS"]
    API --> EXPORT["Generadores Nativos (PDF pdf-lib / DOCX JSZip)"]
    API --> DB[("SQLite + Prisma ORM")]
    EXPORT --> OUT["Archivos Descargables (CV PDF/DOCX + 3 Guías PDF)"]
```

---

## Stack Tecnológico

| Categoría | Tecnología | Propósito Principal |
| :--- | :--- | :--- |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript 5.7 | Interfaz modular de 4 fases, vista previa en vivo y estado reactivo |
| **Estilos e Iconografía** | Tailwind CSS 3.4, Lucide React | Diseño sobrio de alto contraste sin emojis en documentos |
| **Backend / API** | Next.js Route Handlers, Zod | Endpoints REST, validación de esquemas y manejo uniforme de errores |
| **IA y Salidas Estructuradas** | `@google/genai` (Gemini 3.5 Flash con respaldo automático) | Parseo curricular, análisis ATS, redacción XYZ, chat y módulos de entrevista |
| **Base de Datos y ORM** | Prisma 6.6 + SQLite (`prisma/dev.db`) | Persistencia local del Perfil Maestro, documentos base e historial completo |
| **Parsers y Scraping** | `unpdf`, `pdf-lib`, `mammoth`, `jszip`, `cheerio` | Extracción de texto e imágenes desde PDF/DOCX y obtención de vacantes por URL |
| **Exportación Documental** | `pdf-lib`, `jszip` (OpenXML) | Generación directa de PDFs con texto real seleccionable y archivos `.docx` |
| **Empaquetado Local** | C# (`csc.exe`) + PowerShell (`launcher/`) | Generación de ejecutable nativo `CV Tailor.exe` para Windows |

---

## Requisitos Previos

- **Node.js:** versión `20.x` o superior (probado en `v26.14.0`).
- **npm:** versión `10.x` o superior.
- **Google Gemini API Key:** clave activa generada en [Google AI Studio](https://aistudio.google.com/apikey).
- **Opcional (solo para compilar `CV Tailor.exe`):** Windows 10/11 con .NET Framework 4.x (`csc.exe`) y PowerShell 5.1+.

---

## Instalación y Configuración Local

1. **Clonar el repositorio:**

```bash
git clone https://github.com/RajeZ0/cv-tailor.git
cd cv-tailor
```

2. **Instalar dependencias:**

```bash
npm install
```

3. **Configurar variables de entorno:**

Copia el archivo de ejemplo `.env.example` a `.env.local` (y `.env` para comandos CLI de Prisma si aplica):

```bash
cp .env.example .env.local
```

Completa los valores requeridos en `.env.local`:

```env
# Clave de API de Google Gemini (obtener en https://aistudio.google.com/apikey)
GEMINI_API_KEY=tu_api_key_de_google_ai_studio

# Modelo principal de Gemini (por defecto: gemini-3.5-flash)
GEMINI_MODEL=gemini-3.5-flash

# Base de datos SQLite local para Prisma
DATABASE_URL="file:./dev.db"
```

4. **Generar el cliente de Prisma y crear la base de datos local:**

```bash
npm run db:generate
npm run db:push
```

5. **Iniciar el servidor de desarrollo:**

```bash
npm run dev
```

La aplicación quedará disponible en `http://localhost:3000`.

6. **Opcional — Compilar el lanzador ejecutable en Windows:**

```bash
npm run build:exe
```

Esto genera `CV Tailor.exe` en la raíz del proyecto para levantar el servidor y abrir la aplicación con doble clic.

---

## Uso y Ejemplos

### Scripts Disponibles

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Inicia el entorno de desarrollo en `http://localhost:3000` |
| `npm run build` | Compila la aplicación optimizada para producción |
| `npm run start` | Ejecuta el servidor en modo producción tras `npm run build` |
| `npm run typecheck` | Ejecuta verificación estricta de tipos (`tsc --noEmit`) |
| `npm run lint` | Ejecuta las reglas de ESLint configuradas por Next.js |
| `npm run db:generate` | Regenera el cliente TypeScript de Prisma |
| `npm run db:push` | Sincroniza el esquema `prisma/schema.prisma` contra SQLite |
| `npm run build:exe` | Compila el lanzador nativo de escritorio `CV Tailor.exe` |

### Endpoints Principales de la API

| Método | Ruta | Función |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Verifica estado del servidor, configuración de `GEMINI_API_KEY` y modelo activo |
| `POST` | `/api/cv/parse` | Extrae texto y fotografía de archivos PDF/DOCX y estructura el Perfil Maestro inicial |
| `GET` / `PUT` | `/api/profile` | Obtiene o actualiza manualmente el Perfil Maestro persistido |
| `POST` | `/api/profile/interview` | Genera preguntas de enriquecimiento detectando brechas y métricas faltantes |
| `POST` | `/api/profile/consolidate` | Integra respuestas al Perfil Maestro con fusión segura no destructiva |
| `POST` | `/api/profile/import-evidence` | Extrae certificaciones o evidencias desde imágenes o PDFs mediante Gemini multimodal |
| `POST` | `/api/vacancy/scrape` | Extrae descripción de vacante desde URL pública con respaldo manual |
| `POST` | `/api/vacancy/analyze` | Calcula score ATS, keywords faltantes, software obligatorio y preguntas de ajuste |
| `POST` | `/api/vacancy/discover` | Busca vacantes activas por zona/carrera y las clasifica por afinidad al perfil |
| `POST` | `/api/cv/generate` | Genera el CV optimizado ATS en español o inglés y la guía de postulación |
| `POST` | `/api/cv/reinforce` | Refuerza keywords y viñetas XYZ detectadas por el auditor ATS |
| `POST` | `/api/cv/pdf` | Genera y descarga el CV en formato PDF nativo de 1 página con texto seleccionable |
| `POST` | `/api/cv/docx` | Genera y descarga el CV en formato Word (`.docx`) de una sola columna |
| `POST` | `/api/vacancy/interview-prep` | Genera el plan de estudio y preparación cruzando vacante y CV enviado |
| `POST` | `/api/vacancy/study-deep-dive` | Genera módulo profundo por tema con caso simulado, flashcards y narrativa CV |
| `POST` | `/api/vacancy/study-cv-story` | Reescribe la narrativa en primera persona a partir de respuestas operativas reales |
| `POST` | `/api/vacancy/presentation-guide` | Genera libreto de presentación en 1ª persona con datos de empresa y preguntas personales |
| `POST` | `/api/vacancy/interview-prep/pdf` | Exporta PDF según `mode`: `"full"`, `"flashcards_dossier"` o `"presentation_guide"` |
| `GET` / `PATCH` / `DELETE` | `/api/history` y `/api/history/[id]` | Gestiona el historial de vacantes, seguimiento de postulaciones y estados |

### Ejemplos de Solicitud y Respuesta

#### Verificación de salud del servicio (`GET /api/health`)

```bash
curl http://localhost:3000/api/health
```

```json
{
  "ok": true,
  "geminiConfigured": true,
  "model": "gemini-3.5-flash"
}
```

#### Descarga del Cuadernillo PDF de Casos Simulados, Conexión CV y Flashcards

```bash
curl -X POST http://localhost:3000/api/vacancy/interview-prep/pdf \
  -H "Content-Type: application/json" \
  -d '{
    "applicationId": "cmxxxxxxxxxxxxxxx",
    "mode": "flashcards_dossier"
  }' \
  --output CV_Casos_y_Flashcards.pdf
```

Valores soportados para `mode`:
- `"full"`: Guía completa de estudio y preparación.
- `"flashcards_dossier"`: Casos prácticos simulados, conexión paso a paso con el CV real y compendio de todas las flashcards (acepta `topicId` opcional).
- `"presentation_guide"`: Guion en primera persona listo para decir (presentación, datos de la empresa, información de valor y preguntas personales).

---

## Estructura del Proyecto

```text
cv-tailor/
├── launcher/                         # Código fuente C# y scripts para compilar CV Tailor.exe
│   ├── CVTailorLauncher.cs           # Aplicación WinForms con ícono en bandeja del sistema
│   ├── build-exe.ps1                 # Script de compilación con csc.exe
│   └── generate-icon.ps1             # Generador de ícono .ico
├── prisma/
│   └── schema.prisma                 # Modelos MasterProfile, BaseDocument y VacancyApplication
├── public/
│   └── uploads/                      # Almacenamiento local de fotografías de perfil
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── cv/                   # Parseo, foto, generación, refuerzo ATS y export PDF/DOCX
│   │   │   ├── health/               # Diagnóstico de entorno y modelo Gemini
│   │   │   ├── history/              # Historial y seguimiento de postulaciones (CRUD)
│   │   │   ├── profile/              # Perfil Maestro, entrevista, deep-dive e ingesta multimodal
│   │   │   └── vacancy/              # Scraping, análisis ATS, explorador, chat y preparación PDF
│   │   ├── globals.css               # Estilos globales y reglas de impresión limpia
│   │   ├── layout.tsx                # Layout raíz de la aplicación
│   │   └── page.tsx                  # Orquestador principal de fases y vistas
│   ├── components/
│   │   ├── discover/                 # Explorador de vacantes y radar por carrera
│   │   ├── interview/                # Panel de preparación de entrevistas, flashcards y PDFs
│   │   ├── layout/                   # Barra de fases, historial lateral y alertas de API
│   │   ├── phase1/                   # Carga multi-CV y gestión de fotografía
│   │   ├── phase2/                   # Enriquecimiento y editor completo del Perfil Maestro
│   │   ├── phase3/                   # Formulario de vacante, score ATS y preguntas de ajuste
│   │   ├── phase4/                   # Vista previa en vivo del CV, auditoría y exportación
│   │   ├── shared/                   # Asistente Q&A contextual por vacante
│   │   └── tracker/                  # Tablero de seguimiento de postulaciones
│   ├── lib/
│   │   ├── ats/                      # Motor de auditoría ATS y formateo seguro de texto
│   │   ├── docx/                     # Generador nativo de archivos .docx (OpenXML)
│   │   ├── parsers/                  # Extractores PDF/DOCX/imágenes y scraper de URLs
│   │   ├── pdf/                      # Generadores nativos PDF para CV y 3 guías de entrevista
│   │   ├── prompts/                  # Prompts estructurados y esquemas JSON para Gemini
│   │   ├── study/                    # Catálogo de enlaces oficiales verificados por tema
│   │   ├── db.ts                     # Instancia singleton de PrismaClient
│   │   ├── gemini.ts                 # Cliente Gemini con reintentos y cadena de fallback
│   │   └── profileMerge.ts           # Fusión no destructiva del Perfil Maestro
│   └── types/                        # Contratos TypeScript (MasterProfile, TailoredCV, Vacancy)
├── .env.example                      # Plantilla de variables de entorno
├── next.config.ts                    # Configuración de Next.js
├── package.json                      # Dependencias y scripts del proyecto
└── tsconfig.json                     # Configuración estricta de TypeScript
```

---

## Despliegue

### Ejecución Local en Producción

```bash
npm run build
npm run start
```

### Consideraciones para Despliegue en Nube (Vercel / Railway / Render)

- **Base de datos:** El repositorio utiliza SQLite (`prisma/dev.db`) para operar de forma 100% local sin infraestructura externa. Para despliegues serverless (como Vercel), sustituye el proveedor `sqlite` en `prisma/schema.prisma` por PostgreSQL (Supabase, Neon o Railway) y configura `DATABASE_URL` en las variables de entorno de la plataforma.
- **Almacenamiento de fotografías:** Las imágenes se guardan en `public/uploads/`. En despliegues con sistema de archivos efímero, reemplaza el guardado local en `src/app/api/cv/photo/route.ts` por almacenamiento de objetos (por ejemplo, Vercel Blob, Cloudflare R2 o Supabase Storage).
- **Seguridad de credenciales:** Nunca subas `.env`, `.env.local` ni `prisma/dev.db` al control de versiones; los tres se encuentran excluidos mediante `.gitignore`.

---

## Licencia y Autor

Este proyecto se distribuye bajo la licencia **MIT**. Consulta el archivo `LICENSE` para más detalles.

Desarrollado por **Juan Pablo Del Valle González** — [https://github.com/RajeZ0](https://github.com/RajeZ0)
