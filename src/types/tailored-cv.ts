export interface TailoredExperience {
  company: string;
  role: string;
  location: string;
  dateRange: string;
  bullets: string[];
}

export interface TailoredProject {
  name: string;
  context: string;
  dateRange: string;
  bullets: string[];
}

export interface TailoredEducation {
  institution: string;
  degree: string;
  dateRange: string;
  details: string;
}

export interface TailoredSkillCategory {
  category: string;
  items: string;
}

export interface TailoredCV {
  language: "es" | "en";
  header: {
    fullName: string;
    targetHeadline?: string;
    contactLine: string;
  };
  summary: string;
  experiences: TailoredExperience[];
  projects: TailoredProject[];
  education: TailoredEducation[];
  certifications: string[];
  skills: TailoredSkillCategory[];
  languages: string[];
}

export interface GapStrategy {
  gap: string;
  howToAddress: string;
}

export interface ApplicationGuide {
  tips: string[];
  gapStrategies: GapStrategy[];
  recruiterMessage: string;
  keywordsIntegrated: string[];
}

export interface GeneratedCVPayload {
  cv: TailoredCV;
  guide: ApplicationGuide;
}

export interface PhotoLayout {
  placement: "header" | "free";
  x: number;
  y: number;
  width: number;
  height: number;
  shape: "rect" | "rounded" | "circle";
  objectPosY: number; // 0 to 100 (%)
  border: boolean;
}

export const DEFAULT_PHOTO_LAYOUT: PhotoLayout = {
  placement: "header",
  x: 702,
  y: 22,
  width: 68,
  height: 82,
  shape: "rounded",
  objectPosY: 20,
  border: false,
};

export function normalizePhotoLayout(raw?: Partial<PhotoLayout> | null): PhotoLayout {
  return {
    placement: raw?.placement === "free" ? "free" : "header",
    x: typeof raw?.x === "number" ? raw.x : DEFAULT_PHOTO_LAYOUT.x,
    y: typeof raw?.y === "number" ? raw.y : DEFAULT_PHOTO_LAYOUT.y,
    width: typeof raw?.width === "number" ? raw.width : DEFAULT_PHOTO_LAYOUT.width,
    height: typeof raw?.height === "number" ? raw.height : DEFAULT_PHOTO_LAYOUT.height,
    shape:
      raw?.shape === "rect" || raw?.shape === "circle" || raw?.shape === "rounded"
        ? raw.shape
        : DEFAULT_PHOTO_LAYOUT.shape,
    objectPosY:
      typeof raw?.objectPosY === "number" ? raw.objectPosY : DEFAULT_PHOTO_LAYOUT.objectPosY,
    border: typeof raw?.border === "boolean" ? raw.border : DEFAULT_PHOTO_LAYOUT.border,
  };
}
