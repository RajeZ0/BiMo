import { z } from "zod";

export const LinkSchema = z.object({
  label: z.string(),
  url: z.string(),
});

export const PhotoSchema = z.object({
  url: z.string().nullable(),
  mimeType: z.string().nullable(),
  includeByDefault: z.boolean().default(true),
});

export const AchievementSchema = z.object({
  description: z.string(),
  metric: z.string().nullable().default(null),
  verified: z.boolean().default(true),
});

export const ExperienceSchema = z.object({
  id: z.string(),
  company: z.string(),
  role: z.string(),
  employmentType: z.string().nullable().default(null),
  location: z.string().nullable().default(null),
  startDate: z.string().nullable().default(null),
  endDate: z.string().nullable().default(null),
  isCurrent: z.boolean().default(false),
  summary: z.string().default(""),
  responsibilities: z.array(z.string()).default([]),
  achievements: z.array(AchievementSchema).default([]),
  technologies: z.array(z.string()).default([]),
  domains: z.array(z.string()).default([]),
});

export const ProjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  organization: z.string().nullable().default(null),
  role: z.string().nullable().default(null),
  startDate: z.string().nullable().default(null),
  endDate: z.string().nullable().default(null),
  description: z.string().default(""),
  achievements: z.array(AchievementSchema).default([]),
  technologies: z.array(z.string()).default([]),
  url: z.string().nullable().default(null),
});

export const EducationSchema = z.object({
  id: z.string(),
  institution: z.string(),
  degree: z.string(),
  status: z.string().default("en_curso"),
  statusDetail: z.string().nullable().default(null),
  startDate: z.string().nullable().default(null),
  endDate: z.string().nullable().default(null),
  gpa: z.string().nullable().default(null),
  relevantCoursework: z.array(z.string()).default([]),
});

export const CertificationSchema = z.object({
  id: z.string(),
  name: z.string(),
  issuer: z.string(),
  date: z.string().nullable().default(null),
});

export const SkillGroupSchema = z.object({
  category: z.string(),
  items: z.array(z.string()).default([]),
});

export const LanguageSchema = z.object({
  language: z.string(),
  level: z.string(),
  notes: z.string().nullable().default(null),
});

export const VerifiedFactSchema = z.object({
  id: z.string(),
  source: z.enum(["phase2_enrichment", "phase3_vacancy_fit", "evidence_import", "manual"]),
  question: z.string(),
  answer: z.string(),
  relatedExperienceId: z.string().nullable().default(null),
  confirmedAt: z.string(),
});

export const MasterProfileSchema = z.object({
  schemaVersion: z.string().default("1.0.0"),
  updatedAt: z.string(),
  basics: z.object({
    fullName: z.string().default(""),
    headline: z.string().default(""),
    email: z.string().default(""),
    phone: z.string().default(""),
    location: z.object({
      city: z.string().default(""),
      state: z.string().default(""),
      country: z.string().default(""),
    }),
    links: z.array(LinkSchema).default([]),
    photo: PhotoSchema.default({
      url: null,
      mimeType: null,
      includeByDefault: true,
    }),
    summaryBase: z.string().default(""),
  }),
  preferences: z.object({
    targetRoles: z.array(z.string()).default([]),
    workModalities: z.array(z.string()).default([]),
    willingToRelocate: z.boolean().nullable().default(null),
    willingToTravel: z.boolean().nullable().default(null),
    availability: z.string().default(""),
    preferredLanguages: z.array(z.string()).default(["es"]),
  }),
  experiences: z.array(ExperienceSchema).default([]),
  projects: z.array(ProjectSchema).default([]),
  education: z.array(EducationSchema).default([]),
  certifications: z.array(CertificationSchema).default([]),
  skills: z.array(SkillGroupSchema).default([]),
  languages: z.array(LanguageSchema).default([]),
  verifiedFacts: z.array(VerifiedFactSchema).default([]),
});

export type MasterProfile = z.infer<typeof MasterProfileSchema>;
export type ExperienceItem = z.infer<typeof ExperienceSchema>;
export type ProjectItem = z.infer<typeof ProjectSchema>;
export type EducationItem = z.infer<typeof EducationSchema>;
export type CertificationItem = z.infer<typeof CertificationSchema>;
export type SkillGroup = z.infer<typeof SkillGroupSchema>;
export type LanguageItem = z.infer<typeof LanguageSchema>;
export type VerifiedFact = z.infer<typeof VerifiedFactSchema>;

export interface BaseDocumentSummary {
  id: string;
  fileName: string;
  fileType: string;
  extractedPhoto: string | null;
  textPreview: string;
  createdAt: string;
}

export interface EnrichmentQuestion {
  id: string;
  category: "roles" | "metricas" | "herramientas" | "logistica" | "datos_faltantes";
  question: string;
  context: string;
  placeholder: string;
  relatedExperienceId: string | null;
  priority: "alta" | "media";
}

export interface EnrichmentAnswer {
  questionId: string;
  question: string;
  answer: string;
  skipped?: boolean;
  relatedExperienceId: string | null;
}

export function createEmptyMasterProfile(): MasterProfile {
  return {
    schemaVersion: "1.0.0",
    updatedAt: new Date().toISOString(),
    basics: {
      fullName: "",
      headline: "",
      email: "",
      phone: "",
      location: {
        city: "",
        state: "",
        country: "",
      },
      links: [],
      photo: {
        url: null,
        mimeType: null,
        includeByDefault: true,
      },
      summaryBase: "",
    },
    preferences: {
      targetRoles: [],
      workModalities: [],
      willingToRelocate: null,
      willingToTravel: null,
      availability: "",
      preferredLanguages: ["es"],
    },
    experiences: [],
    projects: [],
    education: [],
    certifications: [],
    skills: [],
    languages: [],
    verifiedFacts: [],
  };
}

export function calculateProfileCompleteness(profile: MasterProfile | null): number {
  if (!profile) return 0;
  let score = 0;
  if (profile.basics.fullName.trim()) score += 15;
  if (profile.basics.email.trim() && profile.basics.phone.trim()) score += 10;
  if (profile.basics.summaryBase.trim()) score += 10;
  if (profile.experiences.length > 0) score += 20;
  if (profile.education.length > 0) score += 10;
  if (profile.skills.length > 0) score += 10;
  if (profile.preferences.targetRoles.length > 0) score += 10;
  if (profile.preferences.workModalities.length > 0) score += 5;
  if (
    profile.experiences.some((e) => e.achievements.some((a) => a.metric && a.metric.trim().length > 0)) ||
    profile.verifiedFacts.length > 0
  ) {
    score += 10;
  }
  return Math.min(100, score);
}
