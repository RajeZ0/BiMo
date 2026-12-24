"use client";

import { useEffect, useRef, useState } from "react";
import { Move, Plus, X } from "lucide-react";
import type { PhotoLayout, TailoredCV } from "@/types/tailored-cv";
import { parseBoldSegments, serializeEditableToMarkdown } from "@/lib/ats/richText";
import { stripBoldMarkers } from "@/lib/ats/auditCv";

interface CVDocumentProps {
  cv: TailoredCV;
  photoUrl: string | null;
  includePhoto: boolean;
  photoLayout: PhotoLayout;
  layoutDensity: "standard" | "compact";
  onChange: (updated: TailoredCV) => void;
  onPhotoLayoutChange: (layout: PhotoLayout, commit?: boolean) => void;
  onOverflowChange?: (overflows: boolean, heightPx: number) => void;
}

const SHEET_WIDTH = 816;
const SHEET_HEIGHT = 1056;

export function CVDocument({
  cv,
  photoUrl,
  includePhoto,
  photoLayout,
  layoutDensity,
  onChange,
  onPhotoLayoutChange,
  onOverflowChange,
}: CVDocumentProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [interaction, setInteraction] = useState<{
    mode: "drag" | "resize";
    startClientX: number;
    startClientY: number;
    orig: PhotoLayout;
  } | null>(null);

  useEffect(() => {
    const el = sheetRef.current;
    if (!el || !onOverflowChange) return;

    const check = () => {
      const h = el.scrollHeight;
      onOverflowChange(h > 1062, h);
    };

    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [cv, includePhoto, layoutDensity, onOverflowChange]);

  useEffect(() => {
    if (!interaction) return;

    const handlePointerMove = (e: PointerEvent) => {
      const dx = e.clientX - interaction.startClientX;
      const dy = e.clientY - interaction.startClientY;
      const sheetW = sheetRef.current?.clientWidth || SHEET_WIDTH;
      const sheetH = sheetRef.current?.scrollHeight || SHEET_HEIGHT;

      if (interaction.mode === "drag") {
        const nextX = Math.max(
          0,
          Math.min(sheetW - interaction.orig.width, Math.round(interaction.orig.x + dx))
        );
        const nextY = Math.max(
          0,
          Math.min(sheetH - interaction.orig.height, Math.round(interaction.orig.y + dy))
        );
        onPhotoLayoutChange({ ...interaction.orig, x: nextX, y: nextY }, false);
      } else {
        const nextW = Math.max(46, Math.min(180, Math.round(interaction.orig.width + dx)));
        const nextH =
          interaction.orig.shape === "circle"
            ? nextW
            : Math.max(46, Math.min(220, Math.round(interaction.orig.height + dy)));
        onPhotoLayoutChange({ ...interaction.orig, width: nextW, height: nextH }, false);
      }
    };

    const handlePointerUp = () => {
      setInteraction(null);
      onPhotoLayoutChange(photoLayout, true);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [interaction, onPhotoLayoutChange, photoLayout]);

  const isEn = cv.language === "en";
  const compact = layoutDensity === "compact";

  const labels = {
    summary: isEn ? "PROFESSIONAL SUMMARY" : "PERFIL PROFESIONAL",
    experience: isEn ? "WORK EXPERIENCE" : "EXPERIENCIA LABORAL",
    projects: isEn ? "FEATURED PROJECTS" : "PROYECTOS DESTACADOS",
    education: isEn ? "EDUCATION" : "EDUCACIÓN",
    skills: isEn ? "TECHNICAL SKILLS" : "HABILIDADES TÉCNICAS",
    certifications: isEn ? "CERTIFICATIONS" : "CERTIFICACIONES",
    languages: isEn ? "LANGUAGES" : "IDIOMAS",
    certAndLang: isEn ? "CERTIFICATIONS & LANGUAGES" : "CERTIFICACIONES E IDIOMAS",
  };

  const updateExperienceField = (
    idx: number,
    field: "company" | "role" | "location" | "dateRange",
    value: string
  ) => {
    const next = [...cv.experiences];
    next[idx] = { ...next[idx], [field]: value };
    onChange({ ...cv, experiences: next });
  };

  const updateExperienceBullet = (expIdx: number, bulletIdx: number, value: string) => {
    const next = [...cv.experiences];
    const bullets = [...next[expIdx].bullets];
    bullets[bulletIdx] = value;
    next[expIdx] = { ...next[expIdx], bullets };
    onChange({ ...cv, experiences: next });
  };

  const addExperienceBullet = (expIdx: number) => {
    const next = [...cv.experiences];
    next[expIdx] = {
      ...next[expIdx],
      bullets: [...next[expIdx].bullets, "Nuevo logro o responsabilidad cuantificable."],
    };
    onChange({ ...cv, experiences: next });
  };

  const removeExperienceBullet = (expIdx: number, bulletIdx: number) => {
    const next = [...cv.experiences];
    next[expIdx] = {
      ...next[expIdx],
      bullets: next[expIdx].bullets.filter((_, i) => i !== bulletIdx),
    };
    onChange({ ...cv, experiences: next });
  };

  const updateProjectField = (
    idx: number,
    field: "name" | "context" | "dateRange",
    value: string
  ) => {
    const next = [...cv.projects];
    next[idx] = { ...next[idx], [field]: value };
    onChange({ ...cv, projects: next });
  };

  const updateProjectBullet = (projIdx: number, bulletIdx: number, value: string) => {
    const next = [...cv.projects];
    const bullets = [...next[projIdx].bullets];
    bullets[bulletIdx] = value;
    next[projIdx] = { ...next[projIdx], bullets };
    onChange({ ...cv, projects: next });
  };

  const updateEducation = (
    idx: number,
    field: "institution" | "degree" | "dateRange" | "details",
    value: string
  ) => {
    const next = [...cv.education];
    next[idx] = { ...next[idx], [field]: value };
    onChange({ ...cv, education: next });
  };

  const updateSkill = (idx: number, field: "category" | "items", value: string) => {
    const next = [...cv.skills];
    next[idx] = { ...next[idx], [field]: value };
    onChange({ ...cv, skills: next });
  };

  const baseTextClass = compact ? "text-[10.5px] leading-[1.28]" : "text-[11.5px] leading-[1.35]";
  const sectionSpacing = compact ? "mt-2" : "mt-3";
  const headingClass = compact
    ? "border-b border-black pb-0.5 text-[11px] font-bold tracking-[0.04em] text-black uppercase"
    : "border-b border-black pb-0.5 text-[12px] font-bold tracking-[0.04em] text-black uppercase";

  const shapeClass =
    photoLayout.shape === "circle"
      ? "rounded-full"
      : photoLayout.shape === "rounded"
        ? "rounded"
        : "rounded-none";

  const borderClass = photoLayout.border ? "border border-zinc-300" : "";
  const isHeaderPhoto = includePhoto && Boolean(photoUrl) && photoLayout.placement === "header";
  const isFreePhoto = includePhoto && Boolean(photoUrl) && photoLayout.placement === "free";

  return (
    <div
      ref={sheetRef}
      className={`cv-sheet relative mx-auto border border-zinc-300 shadow-sm ${
        compact ? "px-9 py-7" : "px-11 py-8"
      }`}
    >
      {/* Free-Mode Draggable & Resizable Floating Photo Overlay */}
      {isFreePhoto && photoUrl && (
        <div
          style={{
            left: `${photoLayout.x}px`,
            top: `${photoLayout.y}px`,
            width: `${photoLayout.width}px`,
            height: `${photoLayout.height}px`,
          }}
          onPointerDown={(e) => {
            e.preventDefault();
            setInteraction({
              mode: "drag",
              startClientX: e.clientX,
              startClientY: e.clientY,
              orig: photoLayout,
            });
          }}
          title="Arrastra para mover la foto libremente por la hoja"
          className={`group/photo absolute z-20 select-none ${
            interaction?.mode === "drag" ? "cursor-grabbing ring-2 ring-zinc-900" : "cursor-grab"
          }`}
        >
          <img
            src={photoUrl}
            alt="Foto del candidato"
            draggable={false}
            style={{ objectPosition: `center ${photoLayout.objectPosY}%` }}
            className={`h-full w-full bg-white object-cover ${shapeClass} ${borderClass}`}
          />

          {/* Move indicator badge (screen only) */}
          <div className="no-print pointer-events-none absolute -top-5 left-0 hidden items-center gap-1 rounded bg-zinc-950/90 px-1.5 py-0.5 text-[9px] font-medium whitespace-nowrap text-white group-hover/photo:flex">
            <Move className="h-2.5 w-2.5" />
            Arrastra
          </div>

          {/* Corner resize handle (screen only) */}
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              setInteraction({
                mode: "resize",
                startClientX: e.clientX,
                startClientY: e.clientY,
                orig: photoLayout,
              });
            }}
            title="Arrastra esta esquina para redimensionar"
            className="no-print absolute -bottom-1.5 -right-1.5 hidden h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-white bg-zinc-950 shadow group-hover/photo:block"
          />
        </div>
      )}

      {/* Single-column ATS Text Flow */}
      <div className="relative z-10">
        {/* Header — when placement === "header", photo sits flush-right ABOVE the black divider line */}
        <header className="flex items-end justify-between gap-4 border-b-[1.5px] border-black pb-2">
          <div className="min-w-0 flex-1">
            <div
              contentEditable
              suppressContentEditableWarning
              onBlur={(e) =>
                onChange({
                  ...cv,
                  header: { ...cv.header, fullName: e.currentTarget.textContent?.trim() || "" },
                })
              }
              className={`cv-editable font-bold tracking-[0.02em] text-black uppercase ${
                compact ? "text-[19px] leading-tight" : "text-[21px] leading-tight"
              }`}
            >
              {cv.header.fullName}
            </div>
            {cv.header.targetHeadline && (
              <div
                contentEditable
                suppressContentEditableWarning
                onBlur={(e) =>
                  onChange({
                    ...cv,
                    header: {
                      ...cv.header,
                      targetHeadline: e.currentTarget.textContent?.trim() || "",
                    },
                  })
                }
                className={`cv-editable mt-0.5 font-semibold text-zinc-900 ${
                  compact ? "text-[10.5px]" : "text-[11.5px]"
                }`}
              >
                {cv.header.targetHeadline}
              </div>
            )}
            <div
              contentEditable
              suppressContentEditableWarning
              onBlur={(e) =>
                onChange({
                  ...cv,
                  header: { ...cv.header, contactLine: e.currentTarget.textContent?.trim() || "" },
                })
              }
              className={`cv-editable mt-0.5 text-black ${
                compact ? "text-[10px]" : "text-[10.5px]"
              }`}
            >
              {cv.header.contactLine}
            </div>
          </div>

          {isHeaderPhoto && photoUrl && (
            <div
              style={{
                width: `${photoLayout.width}px`,
                height: `${photoLayout.height}px`,
              }}
              className="group/photo relative shrink-0 select-none"
            >
              <img
                src={photoUrl}
                alt="Foto del candidato"
                draggable={false}
                style={{ objectPosition: `center ${photoLayout.objectPosY}%` }}
                className={`h-full w-full bg-white object-cover ${shapeClass} ${borderClass}`}
              />
              {/* Corner resize handle works in header mode too */}
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  setInteraction({
                    mode: "resize",
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    orig: photoLayout,
                  });
                }}
                title="Arrastra esta esquina para ajustar tamaño"
                className="no-print absolute -bottom-1.5 -right-1.5 hidden h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-white bg-zinc-950 shadow group-hover/photo:block"
              />
            </div>
          )}
        </header>

        {/* Professional Summary */}
        {cv.summary && (
          <section className={sectionSpacing}>
            <h2 className={headingClass}>{labels.summary}</h2>
            <p
              contentEditable
              suppressContentEditableWarning
              onBlur={(e) =>
                onChange({ ...cv, summary: e.currentTarget.textContent?.trim() || "" })
              }
              className={`cv-editable mt-1 text-justify text-black ${baseTextClass}`}
            >
              {stripBoldMarkers(cv.summary)}
            </p>
          </section>
        )}

        {/* Experience */}
        {cv.experiences.length > 0 && (
          <section className={sectionSpacing}>
            <h2 className={headingClass}>{labels.experience}</h2>
            <div className={compact ? "mt-1.5 space-y-2" : "mt-2 space-y-2.5"}>
              {cv.experiences.map((exp, expIdx) => (
                <article key={expIdx} className="group/exp">
                  <div className="flex items-baseline justify-between gap-3">
                    <div
                      className={`font-bold text-black ${compact ? "text-[11px]" : "text-[12px]"}`}
                    >
                      <span
                        contentEditable
                        suppressContentEditableWarning
                        onBlur={(e) =>
                          updateExperienceField(
                            expIdx,
                            "company",
                            e.currentTarget.textContent?.trim() || ""
                          )
                        }
                        className="cv-editable"
                      >
                        {exp.company}
                      </span>
                      {" — "}
                      <span
                        contentEditable
                        suppressContentEditableWarning
                        onBlur={(e) =>
                          updateExperienceField(
                            expIdx,
                            "role",
                            e.currentTarget.textContent?.trim() || ""
                          )
                        }
                        className="cv-editable"
                      >
                        {exp.role}
                      </span>
                    </div>
                    <div
                      contentEditable
                      suppressContentEditableWarning
                      onBlur={(e) =>
                        updateExperienceField(
                          expIdx,
                          "dateRange",
                          e.currentTarget.textContent?.trim() || ""
                        )
                      }
                      className={`cv-editable shrink-0 italic text-black ${
                        compact ? "text-[10px]" : "text-[11px]"
                      }`}
                    >
                      {exp.dateRange}
                    </div>
                  </div>

                  <ul className={`mt-0.5 list-disc pl-4 ${compact ? "space-y-0.5" : "space-y-1"}`}>
                    {exp.bullets.map((bullet, bIdx) => (
                      <li key={bIdx} className={`group/bullet relative text-black ${baseTextClass}`}>
                        <span
                          contentEditable
                          suppressContentEditableWarning
                          onBlur={(e) =>
                            updateExperienceBullet(
                              expIdx,
                              bIdx,
                              serializeEditableToMarkdown(e.currentTarget)
                            )
                          }
                          className="cv-editable block pr-4"
                        >
                          {parseBoldSegments(bullet).map((seg, sIdx) =>
                            seg.bold ? (
                              <strong key={sIdx} className="font-bold">
                                {seg.text}
                              </strong>
                            ) : (
                              <span key={sIdx}>{seg.text}</span>
                            )
                          )}
                        </span>
                        <button
                          type="button"
                          title="Eliminar bullet"
                          onClick={() => removeExperienceBullet(expIdx, bIdx)}
                          className="no-print absolute right-0 top-0.5 hidden rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-rose-700 group-hover/bullet:block"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    onClick={() => addExperienceBullet(expIdx)}
                    className="no-print mt-0.5 hidden items-center gap-1 text-[10px] text-zinc-400 hover:text-zinc-900 group-hover/exp:inline-flex"
                  >
                    <Plus className="h-2.5 w-2.5" />
                    Agregar bullet
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Projects */}
        {cv.projects.length > 0 && (
          <section className={sectionSpacing}>
            <h2 className={headingClass}>{labels.projects}</h2>
            <div className={compact ? "mt-1.5 space-y-1.5" : "mt-2 space-y-2"}>
              {cv.projects.map((proj, pIdx) => (
                <article key={pIdx}>
                  <div className="flex items-baseline justify-between gap-3">
                    <div
                      className={`font-bold text-black ${compact ? "text-[11px]" : "text-[12px]"}`}
                    >
                      <span
                        contentEditable
                        suppressContentEditableWarning
                        onBlur={(e) =>
                          updateProjectField(
                            pIdx,
                            "name",
                            e.currentTarget.textContent?.trim() || ""
                          )
                        }
                        className="cv-editable"
                      >
                        {proj.name}
                      </span>
                      {proj.context && (
                        <>
                          {" — "}
                          <span
                            contentEditable
                            suppressContentEditableWarning
                            onBlur={(e) =>
                              updateProjectField(
                                pIdx,
                                "context",
                                e.currentTarget.textContent?.trim() || ""
                              )
                            }
                            className="cv-editable font-normal"
                          >
                            {proj.context}
                          </span>
                        </>
                      )}
                    </div>
                    {proj.dateRange && (
                      <div
                        contentEditable
                        suppressContentEditableWarning
                        onBlur={(e) =>
                          updateProjectField(
                            pIdx,
                            "dateRange",
                            e.currentTarget.textContent?.trim() || ""
                          )
                        }
                        className={`cv-editable shrink-0 italic text-black ${
                          compact ? "text-[10px]" : "text-[11px]"
                        }`}
                      >
                        {proj.dateRange}
                      </div>
                    )}
                  </div>
                  <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
                    {proj.bullets.map((b, bIdx) => (
                      <li key={bIdx} className={`text-black ${baseTextClass}`}>
                        <span
                          contentEditable
                          suppressContentEditableWarning
                          onBlur={(e) =>
                            updateProjectBullet(
                              pIdx,
                              bIdx,
                              serializeEditableToMarkdown(e.currentTarget)
                            )
                          }
                          className="cv-editable block"
                        >
                          {parseBoldSegments(b).map((seg, sIdx) =>
                            seg.bold ? (
                              <strong key={sIdx} className="font-bold">
                                {seg.text}
                              </strong>
                            ) : (
                              <span key={sIdx}>{seg.text}</span>
                            )
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Education */}
        {cv.education.length > 0 && (
          <section className={sectionSpacing}>
            <h2 className={headingClass}>{labels.education}</h2>
            <div className="mt-1 space-y-1">
              {cv.education.map((edu, idx) => (
                <div
                  key={idx}
                  className={`flex items-baseline justify-between gap-3 ${baseTextClass}`}
                >
                  <div>
                    <span
                      contentEditable
                      suppressContentEditableWarning
                      onBlur={(e) =>
                        updateEducation(idx, "degree", e.currentTarget.textContent?.trim() || "")
                      }
                      className="cv-editable font-bold text-black"
                    >
                      {edu.degree}
                    </span>
                    {" — "}
                    <span
                      contentEditable
                      suppressContentEditableWarning
                      onBlur={(e) =>
                        updateEducation(
                          idx,
                          "institution",
                          e.currentTarget.textContent?.trim() || ""
                        )
                      }
                      className="cv-editable text-black"
                    >
                      {edu.institution}
                    </span>
                    {edu.details && (
                      <>
                        {" | "}
                        <span
                          contentEditable
                          suppressContentEditableWarning
                          onBlur={(e) =>
                            updateEducation(
                              idx,
                              "details",
                              e.currentTarget.textContent?.trim() || ""
                            )
                          }
                          className="cv-editable text-black"
                        >
                          {edu.details}
                        </span>
                      </>
                    )}
                  </div>
                  <span
                    contentEditable
                    suppressContentEditableWarning
                    onBlur={(e) =>
                      updateEducation(idx, "dateRange", e.currentTarget.textContent?.trim() || "")
                    }
                    className={`cv-editable shrink-0 italic text-black ${
                      compact ? "text-[10px]" : "text-[11px]"
                    }`}
                  >
                    {edu.dateRange}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Skills */}
        {cv.skills.length > 0 && (
          <section className={sectionSpacing}>
            <h2 className={headingClass}>{labels.skills}</h2>
            <div className="mt-1 space-y-0.5">
              {cv.skills.map((skill, idx) => (
                <div key={idx} className={`text-black ${baseTextClass}`}>
                  <span
                    contentEditable
                    suppressContentEditableWarning
                    onBlur={(e) =>
                      updateSkill(idx, "category", e.currentTarget.textContent?.trim() || "")
                    }
                    className="cv-editable font-bold"
                  >
                    {skill.category}
                  </span>
                  {": "}
                  <span
                    contentEditable
                    suppressContentEditableWarning
                    onBlur={(e) =>
                      updateSkill(idx, "items", e.currentTarget.textContent?.trim() || "")
                    }
                    className="cv-editable"
                  >
                    {skill.items}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Certifications & Languages */}
        {(cv.certifications.length > 0 || cv.languages.length > 0) && (
          <section className={sectionSpacing}>
            <h2 className={headingClass}>
              {cv.certifications.length > 0 && cv.languages.length > 0
                ? labels.certAndLang
                : cv.certifications.length > 0
                  ? labels.certifications
                  : labels.languages}
            </h2>
            <div className={`mt-1 space-y-0.5 text-black ${baseTextClass}`}>
              {cv.certifications.length > 0 && (
                <div>
                  <span className="font-bold">{isEn ? "Certifications" : "Certificaciones"}: </span>
                  <span
                    contentEditable
                    suppressContentEditableWarning
                    onBlur={(e) => {
                      const raw = e.currentTarget.textContent || "";
                      onChange({
                        ...cv,
                        certifications: raw
                          .split(" | ")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      });
                    }}
                    className="cv-editable"
                  >
                    {cv.certifications.join(" | ")}
                  </span>
                </div>
              )}
              {cv.languages.length > 0 && (
                <div>
                  <span className="font-bold">{isEn ? "Languages" : "Idiomas"}: </span>
                  <span
                    contentEditable
                    suppressContentEditableWarning
                    onBlur={(e) => {
                      const raw = e.currentTarget.textContent || "";
                      onChange({
                        ...cv,
                        languages: raw
                          .split(" | ")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      });
                    }}
                    className="cv-editable"
                  >
                    {cv.languages.join(" | ")}
                  </span>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
