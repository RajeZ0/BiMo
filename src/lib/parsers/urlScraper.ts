import * as cheerio from "cheerio";

export interface ScrapeResult {
  ok: boolean;
  blocked: boolean;
  text: string;
  suggestedTitle?: string;
  suggestedCompany?: string;
  reason?: string;
}

function isBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "::1" ||
    lower.startsWith("10.") ||
    lower.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(lower)
  );
}

const ANTI_BOT_PATTERNS = [
  /sign in to view/i,
  /join now/i,
  /authwall/i,
  /just a moment\.\.\./i,
  /enable javascript and cookies to continue/i,
  /checking your browser/i,
  /verify you are human/i,
  /access denied/i,
  /captcha/i,
];

export async function scrapeVacancyUrl(rawUrl: string): Promise<ScrapeResult> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return {
      ok: false,
      blocked: false,
      text: "",
      reason: "La URL proporcionada no tiene un formato válido.",
    };
  }

  if (!["http:", "https:"].includes(parsed.protocol) || isBlockedHost(parsed.hostname)) {
    return {
      ok: false,
      blocked: true,
      text: "",
      reason: "Solo se permiten URLs públicas con protocolo HTTP o HTTPS.",
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(parsed.toString(), {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "es-MX,es;q=0.9,en;q=0.8",
      },
    });

    if ([401, 403, 429, 999].includes(res.status)) {
      return {
        ok: false,
        blocked: true,
        text: "",
        reason: `El portal respondió con código ${res.status} y bloquea la extracción automática. Pega la descripción manualmente.`,
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        blocked: false,
        text: "",
        reason: `No se pudo acceder a la página (código ${res.status}). Pega la descripción manualmente.`,
      };
    }

    const html = await res.text();
    const $ = cheerio.load(html);

    const ogTitle = $('meta[property="og:title"]').attr("content")?.trim();
    const ogSite = $('meta[property="og:site_name"]').attr("content")?.trim();
    const h1Text = $("h1").first().text().trim();

    $("script, style, noscript, iframe, svg, nav, footer, header, form, aside").remove();

    const mainContainer =
      $("main").first().text() ||
      $("article").first().text() ||
      $('[role="main"]').first().text() ||
      $("body").text();

    const normalized = mainContainer
      .replace(/\r/g, "")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .join("\n");

    const isAntiBot = ANTI_BOT_PATTERNS.some((rx) => rx.test(normalized));
    if (isAntiBot || normalized.length < 180) {
      return {
        ok: false,
        blocked: true,
        text: "",
        reason:
          "La página requiere inicio de sesión o bloquea la extracción automática. Pega la descripción de la vacante manualmente.",
      };
    }

    return {
      ok: true,
      blocked: false,
      text: normalized.slice(0, 15000),
      suggestedTitle: h1Text || ogTitle || undefined,
      suggestedCompany: ogSite || undefined,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      blocked: true,
      text: "",
      reason: isAbort
        ? "La página tardó demasiado en responder. Pega la descripción manualmente."
        : "No fue posible extraer el texto de la URL. Pega la descripción manualmente.",
    };
  } finally {
    clearTimeout(timeout);
  }
}
