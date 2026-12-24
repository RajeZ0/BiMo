export interface KeywordMatch {
  keyword: string;
  importance: "alta" | "media";
  evidence?: string;
}

export interface RequiredSoftwareItem {
  name: string;
  importance: "obligatorio" | "deseable";
  status: "confirmado" | "no_confirmado";
  evidence?: string;
}

export interface FitQuestion {
  id: string;
  questionType?: "knockout_keyword" | "metric_mining";
  targetExperienceCompany?: string | null;
  requirement: string;
  question: string;
  whyItMatters: string;
  placeholder: string;
}

export interface FitAnswer {
  questionId: string;
  requirement: string;
  question: string;
  hasExperience: "si" | "parcial" | "no";
  appliedAt?: string;
  details: string;
}

export interface VacancyAnalysis {
  matchScore: number;
  summary: string;
  scoreBreakdown: {
    technicalSkills: number;
    experienceRelevance: number;
    toolsAndStack: number;
    educationAndLanguages: number;
  };
  matchedKeywords: KeywordMatch[];
  missingKeywords: KeywordMatch[];
  requiredSoftware?: RequiredSoftwareItem[];
  strengths: string[];
  gaps: string[];
  fitQuestions: FitQuestion[];
}

export type InterviewStageType =
  | "pre_entrevista"
  | "primera_entrevista"
  | "tecnica"
  | "ingles";

export interface StudyFlashcard {
  question: string;
  answer: string;
}

export interface CvStoryClarifyingQuestion {
  id: string;
  question: string;
  placeholder: string;
  userAnswer?: string;
}

export interface CvRealNarrative {
  methodologyUsed: string;
  situation: string;
  stepByStepHowIDidIt: string[];
  resultAndValidation: string;
  spokenScript: string;
}

export interface StudyTopicDeepDive {
  executiveExplanation: string;
  stepByStepFramework: string[];
  realCaseSimulation: {
    scenario: string;
    expertResolution: string;
  };
  quickFlashcards: StudyFlashcard[];
  howToConnectWithYourCv: string;
  cvNarrative?: CvRealNarrative;
  cvClarifyingQuestions?: CvStoryClarifyingQuestion[];
  generatedAt: string;
}

export interface StudyResourceLink {
  title: string;
  url: string;
  type: "doc" | "guide" | "video";
}

export interface StudyTopicItem {
  id: string;
  topic: string;
  priority: "alta" | "media";
  studyPhase?: "brecha_critica" | "defensa_cv" | "refuerzo_tecnico";
  vacancyRequirement?: string;
  cvEvidence?: string;
  studyFocus?: string;
  whyTheyAsk: string;
  keyConcepts: string[];
  practicalExamples?: string[];
  interviewTraps?: string;
  deepDive?: StudyTopicDeepDive | null;
  checked?: boolean;
}

export interface StudyMethodologyStep {
  stepNumber: number;
  title: string;
  duration: string;
  action: string;
}

export interface InterviewKeywordTip {
  keyword: string;
  howToUse: string;
}

export interface ExperienceTalkingPoint {
  company: string;
  role: string;
  angleToHighlight: string;
  starStory: string;
  possibleFollowUp: string;
}

export interface LikelyInterviewQuestion {
  question: string;
  whatTheyEvaluate: string;
  suggestedAnswer: string;
}

export interface InterviewPresentationGuide {
  openingGreetingScript: string;
  companyOverview: {
    whatTheyDo: string;
    roleMission: string;
    keyFactsToMention: string[];
    whyThisCompanyScript: string;
  };
  myValuableInfo: {
    valuePropositionBullets: string[];
    spokenExperienceStories: Array<{
      company: string;
      role: string;
      script: string;
    }>;
    closingPitchScript: string;
  };
  questionsAboutMe: Array<{
    question: string;
    spokenAnswer: string;
  }>;
  questionsToAskCompany: string[];
  generatedAt: string;
}

export interface InterviewPrepKit {
  stage: InterviewStageType;
  language: "es" | "en";
  generatedAt: string;
  pitch60s: string;
  studyMethodology?: StudyMethodologyStep[];
  studyTopics: StudyTopicItem[];
  keywordsToUse: InterviewKeywordTip[];
  experienceTalkingPoints: ExperienceTalkingPoint[];
  likelyQuestions: LikelyInterviewQuestion[];
  questionsToAsk: string[];
  presentationGuide?: InterviewPresentationGuide | null;
}

export interface VacancyChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export type ApplicationOutcome =
  | "pendiente"
  | "en_revision"
  | "entrevista"
  | "prueba_tecnica"
  | "oferta"
  | "rechazada"
  | "sin_respuesta";

export interface DiscoveredVacancy {
  id: string;
  title: string;
  company: string;
  location: string;
  zoneTag: string;
  trackTag?: string;
  modalityLabel: string;
  postedText: string;
  url: string;
  source: string;
  fitLevel?: "alta" | "media" | "baja";
  fitScore?: number;
  fitReason?: string;
}

export interface PortalSearchLink {
  portal: string;
  label: string;
  url: string;
}

export interface VacancyHistoryItem {
  id: string;
  company: string;
  roleTitle: string;
  vacancyUrl: string | null;
  matchScore: number | null;
  status: string;
  includePhoto: boolean;
  photoSize: string;
  layoutDensity: string;
  applied: boolean;
  appliedAt: string | null;
  receivedResponse: boolean;
  gotInterview: boolean;
  interviewStage: string | null;
  applicationOutcome: ApplicationOutcome;
  trackingNotes: string | null;
  createdAt: string;
  updatedAt: string;
}
