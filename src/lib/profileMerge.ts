import {
  MasterProfileSchema,
  type CertificationItem,
  type EducationItem,
  type ExperienceItem,
  type LanguageItem,
  type MasterProfile,
  type ProjectItem,
  type SkillGroup,
} from "@/types/master-profile";

function norm(s: string | null | undefined): string {
  return (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function dedupeStrings(arr: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of arr) {
    const clean = raw.trim();
    const key = norm(clean);
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function mergeExperiences(prev: ExperienceItem[], incoming: ExperienceItem[]): ExperienceItem[] {
  const result = prev.map((e) => ({ ...e }));

  for (const inc of incoming) {
    const incKey = norm(inc.company);
    const idx = result.findIndex(
      (e) => (e.id && e.id === inc.id) || (incKey && norm(e.company) === incKey)
    );
    if (idx === -1) {
      result.push(inc);
    } else {
      const cur = result[idx];
      const achMap = new Map<string, ExperienceItem["achievements"][number]>();
      for (const a of [...cur.achievements, ...inc.achievements]) {
        const k = norm(a.description);
        if (k) achMap.set(k, a);
      }
      result[idx] = {
        ...cur,
        role: inc.role || cur.role,
        location: inc.location || cur.location,
        startDate: inc.startDate || cur.startDate,
        endDate: inc.isCurrent ? null : inc.endDate || cur.endDate,
        isCurrent: inc.isCurrent,
        summary: inc.summary || cur.summary,
        responsibilities: dedupeStrings([
          ...cur.responsibilities,
          ...inc.responsibilities,
        ]),
        achievements: Array.from(achMap.values()),
        technologies: dedupeStrings([...cur.technologies, ...inc.technologies]),
        domains: dedupeStrings([...cur.domains, ...inc.domains]),
      };
    }
  }
  return result;
}

function mergeProjects(prev: ProjectItem[], incoming: ProjectItem[]): ProjectItem[] {
  const result = prev.map((p) => ({ ...p }));
  for (const inc of incoming) {
    const incKey = norm(inc.name);
    const idx = result.findIndex(
      (p) => (p.id && p.id === inc.id) || (incKey && norm(p.name) === incKey)
    );
    if (idx === -1) {
      result.push(inc);
    } else {
      const cur = result[idx];
      result[idx] = {
        ...cur,
        ...inc,
        description: inc.description || cur.description,
        technologies: dedupeStrings([...cur.technologies, ...inc.technologies]),
      };
    }
  }
  return result;
}

function mergeEducation(prev: EducationItem[], incoming: EducationItem[]): EducationItem[] {
  const result = prev.map((e) => ({ ...e }));
  for (const inc of incoming) {
    const incKey = norm(inc.institution);
    const idx = result.findIndex(
      (e) => (e.id && e.id === inc.id) || (incKey && norm(e.institution) === incKey)
    );
    if (idx === -1) {
      result.push(inc);
    } else {
      const cur = result[idx];
      result[idx] = {
        ...cur,
        degree: inc.degree || cur.degree,
        status: inc.status || cur.status,
        statusDetail: inc.statusDetail ?? cur.statusDetail,
        startDate: inc.startDate || cur.startDate,
        endDate: inc.endDate || cur.endDate,
        relevantCoursework: dedupeStrings([
          ...cur.relevantCoursework,
          ...inc.relevantCoursework,
        ]),
      };
    }
  }
  return result;
}

function mergeCertifications(
  prev: CertificationItem[],
  incoming: CertificationItem[]
): CertificationItem[] {
  const result = prev.map((c) => ({ ...c }));
  for (const inc of incoming) {
    const incKey = norm(inc.name);
    const idx = result.findIndex(
      (c) => (c.id && c.id === inc.id) || (incKey && norm(c.name) === incKey)
    );
    if (idx === -1) {
      result.push(inc);
    } else {
      const cur = result[idx];
      result[idx] = {
        ...cur,
        issuer: inc.issuer || cur.issuer,
        date: inc.date || cur.date,
      };
    }
  }
  return result;
}

function mergeSkills(prev: SkillGroup[], incoming: SkillGroup[]): SkillGroup[] {
  const result = prev.map((g) => ({ ...g, items: [...g.items] }));
  for (const inc of incoming) {
    const incKey = norm(inc.category);
    const idx = result.findIndex((g) => norm(g.category) === incKey);
    if (idx === -1) {
      result.push({ category: inc.category, items: dedupeStrings(inc.items) });
    } else {
      result[idx].items = dedupeStrings([...result[idx].items, ...inc.items]);
    }
  }
  return result;
}

function mergeLanguages(prev: LanguageItem[], incoming: LanguageItem[]): LanguageItem[] {
  const result = prev.map((l) => ({ ...l }));
  for (const inc of incoming) {
    const incKey = norm(inc.language);
    const idx = result.findIndex((l) => norm(l.language) === incKey);
    if (idx === -1) {
      result.push(inc);
    } else {
      result[idx] = {
        ...result[idx],
        level: inc.level || result[idx].level,
        notes: inc.notes || result[idx].notes,
      };
    }
  }
  return result;
}

/**
 * Non-destructive merge guard: AI enrichment/consolidation can ADD or ENRICH records,
 * but can NEVER silently drop existing experiences, projects, education, certifications,
 * skills, or photo from the user's Master Profile.
 */
export function mergeMasterProfilesSafely(
  prev: MasterProfile,
  incoming: Omit<MasterProfile, "schemaVersion" | "updatedAt" | "verifiedFacts">,
  verifiedFacts: MasterProfile["verifiedFacts"],
  updatedAt = new Date().toISOString()
): MasterProfile {
  return MasterProfileSchema.parse({
    schemaVersion: prev.schemaVersion || "1.0.0",
    updatedAt,
    basics: {
      fullName: incoming.basics.fullName || prev.basics.fullName,
      headline: incoming.basics.headline || prev.basics.headline,
      email: incoming.basics.email || prev.basics.email,
      phone: incoming.basics.phone || prev.basics.phone,
      location: {
        city: incoming.basics.location.city || prev.basics.location.city,
        state: incoming.basics.location.state || prev.basics.location.state,
        country: incoming.basics.location.country || prev.basics.location.country,
      },
      links: incoming.basics.links.length > 0 ? incoming.basics.links : prev.basics.links,
      photo: prev.basics.photo,
      summaryBase: incoming.basics.summaryBase || prev.basics.summaryBase,
    },
    preferences: {
      targetRoles: dedupeStrings([
        ...prev.preferences.targetRoles,
        ...incoming.preferences.targetRoles,
      ]),
      workModalities: dedupeStrings([
        ...prev.preferences.workModalities,
        ...incoming.preferences.workModalities,
      ]),
      willingToRelocate:
        incoming.preferences.willingToRelocate ?? prev.preferences.willingToRelocate,
      willingToTravel: incoming.preferences.willingToTravel ?? prev.preferences.willingToTravel,
      availability: incoming.preferences.availability || prev.preferences.availability,
      preferredLanguages: dedupeStrings([
        ...prev.preferences.preferredLanguages,
        ...incoming.preferences.preferredLanguages,
      ]),
    },
    experiences: mergeExperiences(prev.experiences, incoming.experiences),
    projects: mergeProjects(prev.projects, incoming.projects),
    education: mergeEducation(prev.education, incoming.education),
    certifications: mergeCertifications(prev.certifications, incoming.certifications),
    skills: mergeSkills(prev.skills, incoming.skills),
    languages: mergeLanguages(prev.languages, incoming.languages),
    verifiedFacts,
  });
}
