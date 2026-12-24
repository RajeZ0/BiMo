import type { StudyResourceLink } from "@/types/vacancy";

interface CuratedSource {
  pattern: RegExp;
  title: string;
  url: string;
  type: "doc" | "guide";
}

// Permanent, verified official documentation & learning portals (zero dead/hallucinated URLs)
const CURATED_SOURCES: CuratedSource[] = [
  {
    pattern: /\b(sql|postgresql|postgres|dba|base de datos|bases de datos|joins?|indices?|consultas?)\b/i,
    title: "PostgreSQL Official Docs — Tutorial SQL",
    url: "https://www.postgresql.org/docs/current/tutorial.html",
    type: "doc",
  },
  {
    pattern: /\b(sql|joins?|select|dml|ddl|queries|dba)\b/i,
    title: "SQLBolt — Ejercicios interactivos de SQL",
    url: "https://sqlbolt.com/",
    type: "guide",
  },
  {
    pattern: /\b(power apps|powerapps|power platform)\b/i,
    title: "Microsoft Learn — Power Apps",
    url: "https://learn.microsoft.com/es-es/power-apps/",
    type: "doc",
  },
  {
    pattern: /\b(power automate|powerautomate|flujos|rpa)\b/i,
    title: "Microsoft Learn — Power Automate",
    url: "https://learn.microsoft.com/es-es/power-automate/",
    type: "doc",
  },
  {
    pattern: /\b(power bi|powerbi|dax|dashboards?|bi|business intelligence)\b/i,
    title: "Microsoft Learn — Power BI",
    url: "https://learn.microsoft.com/es-es/power-bi/",
    type: "doc",
  },
  {
    pattern: /\b(sharepoint|microsoft 365|m365|office 365|teams|exchange)\b/i,
    title: "Microsoft Learn — Microsoft 365 Admin",
    url: "https://learn.microsoft.com/es-es/microsoft-365/admin/",
    type: "doc",
  },
  {
    pattern: /\b(active directory|windows server|gpo|ldap|entra|azure ad)\b/i,
    title: "Microsoft Learn — Windows Server & Active Directory",
    url: "https://learn.microsoft.com/es-es/windows-server/identity/ad-ds/get-started/virtual-dc/active-directory-domain-services-overview",
    type: "doc",
  },
  {
    pattern: /\b(azure|cloud|nube)\b/i,
    title: "Microsoft Learn — Fundamentos de Azure",
    url: "https://learn.microsoft.com/es-es/training/azure/",
    type: "doc",
  },
  {
    pattern: /\b(aws|amazon web services)\b/i,
    title: "AWS Documentation — Getting Started",
    url: "https://docs.aws.amazon.com/es_es/",
    type: "doc",
  },
  {
    pattern: /\b(itil|itsm|sla|incidentes?|service desk|mesa de ayuda|rca|causa ra[ií]z)\b/i,
    title: "Atlassian ITSM — Guías ITIL, Incidentes y SLAs",
    url: "https://www.atlassian.com/es/itsm/itil",
    type: "guide",
  },
  {
    pattern: /\b(servicenow)\b/i,
    title: "ServiceNow Product Documentation",
    url: "https://docs.servicenow.com/",
    type: "doc",
  },
  {
    pattern: /\b(zendesk)\b/i,
    title: "Zendesk Support Help Center",
    url: "https://support.zendesk.com/hc/es",
    type: "doc",
  },
  {
    pattern: /\b(scrum|agile|[aá]gil|kanban|jira|waterfall|pmbok|pmo|proyectos?)\b/i,
    title: "Atlassian Agile Coach — Scrum, Kanban y Gestión",
    url: "https://www.atlassian.com/es/agile",
    type: "guide",
  },
  {
    pattern: /\b(sap|erp|abap|s\/4hana)\b/i,
    title: "SAP Learning — Rutas Oficiales Gratuitas",
    url: "https://learning.sap.com/",
    type: "doc",
  },
  {
    pattern: /\b(linux|ubuntu|fedora|unix|bash|shell|systemd|squid)\b/i,
    title: "Linux Journey — Administración y Comandos Linux",
    url: "https://linuxjourney.com/",
    type: "guide",
  },
  {
    pattern: /\b(redes?|ip|dns|dhcp|tcp|vlan|vpn|cisco|switches?|routers?|cableado|firewall|fortinet|seguridad|ciberseguridad|osi)\b/i,
    title: "Cloudflare Learning — Redes, DNS, TCP/IP y Seguridad",
    url: "https://www.cloudflare.com/es-es/learning/network-layer/what-is-the-network-layer/",
    type: "guide",
  },
  {
    pattern: /\b(fortinet|fortigate|ciberseguridad|seguridad perimetral|owasp|iso 27001)\b/i,
    title: "OWASP Top 10 & Fundamentos de Seguridad",
    url: "https://owasp.org/www-project-top-ten/",
    type: "doc",
  },
  {
    pattern: /\b(docker|contenedores?|kubernetes|ci\/cd|devops)\b/i,
    title: "Docker Official Docs — Get Started",
    url: "https://docs.docker.com/get-started/",
    type: "doc",
  },
  {
    pattern: /\b(react|next\.?js|typescript|javascript|frontend|full ?stack)\b/i,
    title: "MDN Web Docs & React / Next.js",
    url: "https://developer.mozilla.org/es/",
    type: "doc",
  },
  {
    pattern: /\b(laravel|php|api|rest|backend)\b/i,
    title: "Laravel Official Documentation",
    url: "https://laravel.com/docs",
    type: "doc",
  },
  {
    pattern: /\b(python|pandas|etl|ciencia de datos|ia|inteligencia artificial|ai)\b/i,
    title: "Python Official Tutorial (ES)",
    url: "https://docs.python.org/es/3/tutorial/",
    type: "doc",
  },
  {
    pattern: /\b(excel|tablas din[aá]micas|vlookup|buscarv|macros)\b/i,
    title: "Microsoft Support — Fórmulas y Tablas Dinámicas Excel",
    url: "https://support.microsoft.com/es-es/excel",
    type: "doc",
  },
  {
    pattern: /\b(git|github|control de versiones)\b/i,
    title: "Pro Git Book (Oficial en Español)",
    url: "https://git-scm.com/book/es/v2",
    type: "doc",
  },
  {
    pattern: /\b(calidad|qa|testing|pruebas|iso 9001|ehs|gmp|validaci[oó]n|pdocs|desviaciones)\b/i,
    title: "Guru99 — Guías de QA, Pruebas y Calidad Software",
    url: "https://www.guru99.com/software-testing.html",
    type: "guide",
  },
];

export function buildVerifiedStudyLinks(
  topic: string,
  keyConcepts: string[],
  language: "es" | "en" = "es"
): StudyResourceLink[] {
  const haystack = `${topic} ${keyConcepts.join(" ")}`;
  const links: StudyResourceLink[] = [];
  const seenUrls = new Set<string>();

  for (const src of CURATED_SOURCES) {
    if (src.pattern.test(haystack) && !seenUrls.has(src.url)) {
      seenUrls.add(src.url);
      links.push({ title: src.title, url: src.url, type: src.type });
      if (links.length >= 2) break;
    }
  }

  // Always add guaranteed working YouTube & Official Docs search links tailored to the exact topic
  const cleanTopic = topic.replace(/[()[\]]/g, " ").replace(/\s+/g, " ").trim();
  const ytQuery = encodeURIComponent(
    language === "en"
      ? `${cleanTopic} interview preparation tutorial`
      : `${cleanTopic} entrevista tecnica explicacion`
  );
  links.push({
    title: language === "en" ? `YouTube: ${cleanTopic}` : `Videos de repaso: ${cleanTopic}`,
    url: `https://www.youtube.com/results?search_query=${ytQuery}`,
    type: "video",
  });

  if (links.length < 3) {
    const msQuery = encodeURIComponent(cleanTopic);
    links.push({
      title: `Buscar guías técnicas: ${cleanTopic}`,
      url: `https://learn.microsoft.com/es-es/search/?terms=${msQuery}`,
      type: "guide",
    });
  }

  return links.slice(0, 3);
}
