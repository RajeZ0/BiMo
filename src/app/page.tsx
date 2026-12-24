"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { TopStepper, type AppViewMode, type PhaseNumber } from "@/components/layout/TopStepper";
import { HistorySidebar } from "@/components/layout/HistorySidebar";
import { ApiKeyBanner } from "@/components/layout/ApiKeyBanner";
import { Phase1BaseCV } from "@/components/phase1/Phase1BaseCV";
import { Phase2Enrichment } from "@/components/phase2/Phase2Enrichment";
import { Phase3Vacancy, type ActiveVacancyState } from "@/components/phase3/Phase3Vacancy";
import { Phase4Generator } from "@/components/phase4/Phase4Generator";
import { ApplicationTracker } from "@/components/tracker/ApplicationTracker";
import { VacancyExplorer } from "@/components/discover/VacancyExplorer";
import { InterviewPrepPanel } from "@/components/interview/InterviewPrepPanel";
import type { BaseDocumentSummary, MasterProfile } from "@/types/master-profile";
import type { VacancyHistoryItem } from "@/types/vacancy";
import { DEFAULT_PHOTO_LAYOUT, normalizePhotoLayout } from "@/types/tailored-cv";

function createEmptyVacancy(includePhotoDefault: boolean): ActiveVacancyState {
  return {
    id: null,
    company: "",
    roleTitle: "",
    vacancyUrl: "",
    vacancyDescription: "",
    analysis: null,
    fitAnswers: [],
    generatedCv: null,
    applicationGuide: null,
    chatHistory: [],
    interviewPrep: null,
    includePhoto: includePhotoDefault,
    photoSize: "md",
    photoLayout: DEFAULT_PHOTO_LAYOUT,
    layoutDensity: "standard",
  };
}

export default function CVTailorApp() {
  const [booting, setBooting] = useState(true);
  const [geminiConfigured, setGeminiConfigured] = useState(true);
  const [geminiModel, setGeminiModel] = useState("gemini-3.5-flash");

  const [phase, setPhase] = useState<PhaseNumber>(1);
  const [activeView, setActiveView] = useState<AppViewMode>("phases");
  const [showInterviewPrep, setShowInterviewPrep] = useState(false);
  const [profile, setProfile] = useState<MasterProfile | null>(null);
  const [isEnriched, setIsEnriched] = useState(false);
  const [documents, setDocuments] = useState<BaseDocumentSummary[]>([]);
  const [history, setHistory] = useState<VacancyHistoryItem[]>([]);
  const [activeVacancy, setActiveVacancy] = useState<ActiveVacancyState>(
    createEmptyVacancy(true)
  );

  const loadHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/history");
      if (res.ok) {
        const data = await res.json();
        setHistory(data.items || []);
      }
    } catch {
      // Non-blocking
    }
  }, []);

  const loadProfile = useCallback(async () => {
    try {
      const res = await fetch("/api/profile");
      if (res.ok) {
        const data = await res.json();
        setProfile(data.profile || null);
        setIsEnriched(Boolean(data.isEnriched));
        setDocuments(data.documents || []);
        return data;
      }
    } catch {
      // Non-blocking
    }
    return null;
  }, []);

  useEffect(() => {
    const init = async () => {
      try {
        const [healthRes, profileData] = await Promise.all([
          fetch("/api/health").then((r) => r.json()).catch(() => null),
          loadProfile(),
          loadHistory(),
        ]);

        if (healthRes) {
          setGeminiConfigured(Boolean(healthRes.geminiConfigured));
          if (healthRes.model) setGeminiModel(healthRes.model);
        }

        if (profileData?.profile) {
          setActiveVacancy(
            createEmptyVacancy(Boolean(profileData.profile.basics.photo.url))
          );
          if (profileData.isEnriched) {
            setPhase(3);
          } else {
            setPhase(2);
          }
        } else {
          setPhase(1);
        }
      } finally {
        setBooting(false);
      }
    };
    init();
  }, [loadHistory, loadProfile]);

  const handleSelectApplication = async (id: string, openPrep = false) => {
    try {
      const res = await fetch(`/api/history/${id}`);
      if (!res.ok) return;
      const data = await res.json();
      const loaded: ActiveVacancyState = {
        id: data.id,
        company: data.company,
        roleTitle: data.roleTitle,
        vacancyUrl: data.vacancyUrl || "",
        vacancyDescription: data.vacancyDescription || "",
        analysis: data.analysis || null,
        fitAnswers: data.fitAnswers || [],
        generatedCv: data.generatedCv || null,
        applicationGuide: data.applicationGuide || null,
        chatHistory: data.chatHistory || [],
        interviewPrep: data.interviewPrep || null,
        includePhoto: Boolean(data.includePhoto),
        photoSize: (data.photoSize as "sm" | "md" | "lg") || "md",
        photoLayout: normalizePhotoLayout(data.photoLayout),
        layoutDensity: (data.layoutDensity as "standard" | "compact") || "standard",
      };
      setActiveVacancy(loaded);
      setActiveView("phases");
      setShowInterviewPrep(openPrep);
      setPhase(loaded.generatedCv ? 4 : 3);
    } catch {
      // Ignore transient error
    }
  };

  const handleDeleteApplication = async (id: string) => {
    await fetch(`/api/history/${id}`, { method: "DELETE" });
    if (activeVacancy.id === id) {
      setActiveVacancy(createEmptyVacancy(Boolean(profile?.basics.photo.url)));
      if (phase === 4) setPhase(3);
    }
    loadHistory();
  };

  const handleNewVacancy = () => {
    setActiveVacancy(createEmptyVacancy(Boolean(profile?.basics.photo.url)));
    setActiveView("phases");
    setPhase(3);
  };

  const handleSelectDiscoveredVacancy = (job: {
    company: string;
    roleTitle: string;
    vacancyUrl: string;
  }) => {
    setActiveVacancy({
      ...createEmptyVacancy(Boolean(profile?.basics.photo.url)),
      company: job.company,
      roleTitle: job.roleTitle,
      vacancyUrl: job.vacancyUrl,
    });
    setActiveView("phases");
    setPhase(3);
  };

  const handleTrackerItemUpdated = (id: string, patch: Partial<VacancyHistoryItem>) => {
    setHistory((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50">
        <div className="flex items-center gap-2 text-xs font-medium text-zinc-600">
          <Loader2 className="h-4 w-4 animate-spin text-zinc-900" />
          Cargando CV Tailor...
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-zinc-50">
      <TopStepper
        currentPhase={phase}
        activeView={activeView}
        trackerCount={history.length}
        onSelectPhase={(p) => {
          setActiveView("phases");
          setShowInterviewPrep(false);
          setPhase(p);
        }}
        onOpenDiscover={() => {
          setShowInterviewPrep(false);
          setActiveView("discover");
        }}
        onOpenTracker={() => {
          setShowInterviewPrep(false);
          setActiveView("tracker");
        }}
        hasBaseProfile={Boolean(profile)}
        isEnriched={isEnriched}
        hasActiveVacancy={Boolean(activeVacancy.analysis)}
        hasGeneratedCv={Boolean(activeVacancy.generatedCv)}
      />

      <ApiKeyBanner configured={geminiConfigured} model={geminiModel} />

      <div className="print-only-container flex flex-1 overflow-hidden">
        <HistorySidebar
          profile={profile}
          isEnriched={isEnriched}
          history={history}
          activeApplicationId={activeView === "phases" ? activeVacancy.id : null}
          activeView={activeView}
          onNewVacancy={() => {
            setShowInterviewPrep(false);
            handleNewVacancy();
          }}
          onOpenDiscover={() => {
            setShowInterviewPrep(false);
            setActiveView("discover");
          }}
          onOpenTracker={() => {
            setShowInterviewPrep(false);
            setActiveView("tracker");
          }}
          onSelectApplication={(id) => handleSelectApplication(id, false)}
          onDeleteApplication={handleDeleteApplication}
          onOpenMasterProfile={() => {
            setShowInterviewPrep(false);
            setActiveView("phases");
            setPhase(2);
          }}
        />

        <main className="print-only-container flex-1 overflow-y-auto">
          {activeView === "tracker" ? (
            <ApplicationTracker
              items={history}
              onOpenApplication={(id) => handleSelectApplication(id, false)}
              onOpenInterviewPrep={(id) => handleSelectApplication(id, true)}
              onDeleteApplication={handleDeleteApplication}
              onNewVacancy={() => {
                setShowInterviewPrep(false);
                handleNewVacancy();
              }}
              onItemUpdated={handleTrackerItemUpdated}
            />
          ) : activeView === "discover" ? (
            <VacancyExplorer
              profile={profile}
              onSelectForTailoring={(job) => {
                setShowInterviewPrep(false);
                handleSelectDiscoveredVacancy(job);
              }}
            />
          ) : showInterviewPrep && activeVacancy.id ? (
            <InterviewPrepPanel
              applicationId={activeVacancy.id}
              company={activeVacancy.company}
              roleTitle={activeVacancy.roleTitle}
              prepKit={activeVacancy.interviewPrep}
              chatMessages={activeVacancy.chatHistory}
              onPrepKitChange={(kit) =>
                setActiveVacancy((prev) => ({ ...prev, interviewPrep: kit }))
              }
              onChatMessagesChange={(msgs) =>
                setActiveVacancy((prev) => ({ ...prev, chatHistory: msgs }))
              }
              onBackToCv={() => setShowInterviewPrep(false)}
            />
          ) : (
            <>
              {phase === 1 && (
                <Phase1BaseCV
                  profile={profile}
                  documents={documents}
                  onProfileUpdated={(updatedProfile, updatedDocs) => {
                    setProfile(updatedProfile);
                    setDocuments(updatedDocs);
                    if (updatedProfile.basics.photo.url) {
                      setActiveVacancy((prev) => ({ ...prev, includePhoto: true }));
                    }
                  }}
                  onDocumentsChanged={() => {
                    loadProfile();
                  }}
                  onNextPhase={() => setPhase(2)}
                />
              )}

              {phase === 2 && profile && (
                <Phase2Enrichment
                  profile={profile}
                  isEnriched={isEnriched}
                  onProfileSaved={(updated, enriched) => {
                    setProfile(updated);
                    setIsEnriched(enriched);
                  }}
                  onNextPhase={() => setPhase(3)}
                />
              )}

              {phase === 3 && profile && (
                <Phase3Vacancy
                  vacancy={activeVacancy}
                  experienceCompanies={Array.from(
                    new Set(profile.experiences.map((e) => e.company.trim()).filter(Boolean))
                  )}
                  onVacancyChange={setActiveVacancy}
                  onProfileSynced={(updatedProfile) => {
                    setProfile(updatedProfile);
                    setIsEnriched(true);
                  }}
                  onGenerated={(generated) => {
                    setActiveVacancy(generated);
                    setPhase(4);
                  }}
                  onHistoryRefresh={loadHistory}
                />
              )}

              {phase === 4 && profile && (
                <Phase4Generator
                  vacancy={activeVacancy}
                  photoUrl={profile.basics.photo.url}
                  onVacancyChange={setActiveVacancy}
                  onProfilePhotoUpdated={(updated) => setProfile(updated)}
                  onOpenInterviewPrep={() => setShowInterviewPrep(true)}
                  onBackToAnalysis={() => setPhase(3)}
                  onHistoryRefresh={loadHistory}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
