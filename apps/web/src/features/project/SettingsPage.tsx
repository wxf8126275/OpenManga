import {
  BUILTIN_LETTERING,
  LETTERING_FONTS,
  MAX_AUTO_REGENERATIONS,
  resolveLettering,
  visualCheckModes,
} from "@openmanga/domain/browser";
import {
  type BubbleType,
  type LetteringDefaults,
  type LetteringStyle,
  type ProjectSettings,
  type SfxDefaults,
  VISUAL_CHECKS,
  type VisualCheck,
  type VisualCheckMode,
} from "@openmanga/schemas";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { get, patch, post } from "../../api/client.ts";
import { qk, useAction, useMeta } from "../../api/hooks.ts";
import type { ChapterListItem, TtsStatus } from "../../api/types.ts";
import {
  ConfirmDialog,
  Field,
  NumberInput,
  PageHeader,
  SaveIndicator,
  toast,
  useAutosave,
} from "../../components/ui.tsx";
import * as omI18n from "../../i18n/index.tsx";
import { t as tr } from "../../i18n/index.tsx";
import { useAiOptions } from "../ai/AiPicker.tsx";
import { EdgePicker } from "../pages/EdgePicker.tsx";
import { LayoutLibrary } from "../pages/LayoutLibrary.tsx";
import { useProject, useProjectId } from "./ProjectLayout.tsx";
import { PronunciationSection } from "./PronunciationSection.tsx";
import { StorageSection } from "./StorageSection.tsx";
import { PublishingSection, VideoSection } from "./VideoSettings.tsx";

type Form = {
  title: string;
  description: string;
  projectType: string;
  language: string;
  readingDirection: string;
  colorMode: string;
  settings: ProjectSettings;
};

export function SettingsPage() {
  const projectId = useProjectId();
  const { data } = useProject();
  const qc = useQueryClient();
  const meta = useMeta();
  const navigate = useNavigate();
  const chapters = useQuery({
    queryKey: qk.chapters(projectId),
    queryFn: () => get<{ chapters: ChapterListItem[] }>(`/projects/${projectId}/chapters`),
    select: (r) => r.chapters,
  });
  const tts = useQuery({ queryKey: ["tts-status"], queryFn: () => get<TtsStatus>("/tts/status"), staleTime: 60_000 });
  const [form, setForm] = useState<Form | null>(null);
  const [confirm, setConfirm] = useState<null | "archive" | "trash">(null);
  const { state, markSaved } = useAutosave(
    form,
    async (v) => {
      if (!v) return;
      // The storage policy has its own save (and owner check), and the publishing text, repurpose plan and thumbnail
      // are written by their own screens and by jobs while this page is open: a copy from when it opened must not
      // put old values back. None is edited here.
      const { storage: _s, youtubePackage: _y, repurpose: _r, thumbnail: _t, ...settings } = v.settings;
      await patch(`/projects/${projectId}`, { ...v, settings });
      await qc.invalidateQueries({ queryKey: qk.project(projectId) });
    },
    { enabled: Boolean(form) && data?.role !== "viewer" },
  );
  useEffect(() => {
    if (data && !form) {
      const p = data.project;
      const loaded = {
        title: p.title,
        description: p.description,
        projectType: p.projectType,
        language: p.language,
        readingDirection: p.readingDirection,
        colorMode: p.colorMode,
        settings: p.settings,
      };
      // What the server has is saved already: opening the page is not an edit.
      markSaved(loaded);
      setForm(loaded);
    }
  }, [data, form]);
  if (!form || !data) return null;
  const owner = data.role === "owner" || data.role === "admin";
  const viewer = data.role === "viewer";
  const s = form.settings;
  const set = (k: keyof Form, v: string) => setForm({ ...form, [k]: v });
  const setS = <K extends keyof ProjectSettings>(k: K, v: ProjectSettings[K]) =>
    setForm({ ...form, settings: { ...form.settings, [k]: v } });
  const num = (k: keyof ProjectSettings, min: number, max: number, step = 1) => (
    <input
      className="input"
      type="number"
      min={min}
      max={max}
      step={step}
      value={Number(s[k] ?? "")}
      onChange={(e) => e.target.value !== "" && setS(k, Number(e.target.value) as never)}
    />
  );
  const refDefault = meta.data?.referenceDefaults;
  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6">
      <PageHeader
        title={tr("project.projectSettings")}
        subtitle={
          viewer ? tr("project.viewOnlyYouCantChangeThisProjectsSettings") : tr("project.changesSaveAutomatically")
        }
        actions={<SaveIndicator state={state} />}
      />
      {/* A viewer sees the settings but can't change them (nothing they type would be saved). */}
      <fieldset disabled={viewer} className="min-w-0 space-y-4">
        <section className="card grid gap-3 p-4 sm:grid-cols-2">
          <h2 className="font-medium sm:col-span-2">{tr("project.general")}</h2>
          <Field label={tr("series.title")}>
            <input className="input" value={form.title} onChange={(e) => set("title", e.target.value)} />
          </Field>
          <Field label={tr("common.language")}>
            <input className="input" value={form.language} onChange={(e) => set("language", e.target.value)} />
          </Field>
          <div className="sm:col-span-2">
            <Field label={tr("dashboard.description")}>
              <textarea
                className="input min-h-16"
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
              />
            </Field>
          </div>
          <Field label={tr("dashboard.projectType")}>
            <select className="input" value={form.projectType} onChange={(e) => set("projectType", e.target.value)}>
              {["manhwa", "manga", "webtoon", "comic", "illustrated_story"].map((t) => (
                <option key={t} value={t}>
                  {t.replace("_", " ")}
                </option>
              ))}
            </select>
          </Field>
          <Field label={tr("dashboard.readingDirection")}>
            <select
              className="input"
              value={form.readingDirection}
              onChange={(e) => set("readingDirection", e.target.value)}
            >
              <option value="ltr">{tr("dashboard.leftToRight")}</option>
              <option value="rtl">{tr("dashboard.rightToLeft")}</option>
              <option value="vertical">{tr("project.vertical")}</option>
            </select>
          </Field>
          <Field label={tr("dashboard.colorMode")} hint={tr("project.becomesAPromptDirective")}>
            <select className="input" value={form.colorMode} onChange={(e) => set("colorMode", e.target.value)}>
              <option value="full_color">{tr("dashboard.fullColor")}</option>
              <option value="grayscale">{tr("dashboard.grayscale")}</option>
              <option value="bw_manga">{tr("dashboard.blackWhiteManga")}</option>
            </select>
          </Field>
          <Field label={tr("project.authorUsedOnCovers")}>
            <input className="input" value={s.author} onChange={(e) => setS("author", e.target.value)} />
          </Field>
          <p className="muted text-xs sm:col-span-2">
            {tr("project.artPresetAndStyleReferencesAreManagedInWorldStyl")}
          </p>
        </section>

        <section className="card grid gap-3 p-4 sm:grid-cols-3">
          <h2 className="font-medium sm:col-span-3">
            {s.format === "film" ? tr("project.shotsGeneration") : tr("project.pagesGeneration")}
          </h2>
          {s.format === "film" ? (
            <>
              <p className="muted text-sm sm:col-span-2">
                {tr("project.narratedVideoProjectEveryPageIsOneFullFrameShotN")}{" "}
              </p>
              <Field label={tr("project.shotFrame")}>
                <select
                  className="input"
                  value={s.filmFrame ?? "16:9"}
                  onChange={(e) => setS("filmFrame", e.target.value as "16:9" | "9:16")}
                >
                  <option value="16:9">{tr("project.aspect169Widescreen")}</option>
                  <option value="9:16">{tr("project.aspect916Vertical")}</option>
                </select>
              </Field>
            </>
          ) : (
            <>
              <Field label={tr("project.defaultPageWidthPx")}>{num("pageWidth", 256, 8000)}</Field>
              <Field label={tr("project.defaultPageHeightPx")}>{num("pageHeight", 256, 20000)}</Field>
            </>
          )}
          <Field
            label={tr("project.aIBudgetCapUSD")}
            hint={tr("project.generationStopsAndAsksOnceThisProjectsSpendReach")}
          >
            <input
              className="input"
              type="number"
              min={0}
              step={1}
              placeholder={tr("project.noCap2")}
              disabled={!owner}
              title={owner ? undefined : tr("project.onlyTheProjectsOwnerCanChangeTheBudget")}
              value={s.budgetUsd ?? ""}
              onChange={(e) => setS("budgetUsd", e.target.value === "" ? null : Math.max(0, Number(e.target.value)))}
            />
          </Field>
          <Field label={tr("project.panelGenerationQuality")} hint={tr("project.lOWIsTheIntendedDefault")}>
            <select
              className="input"
              value={s.imageQuality}
              onChange={(e) => setS("imageQuality", e.target.value as ProjectSettings["imageQuality"])}
            >
              <option value="low">{tr("project.lowRecommended")}</option>
              <option value="medium">{tr("project.medium")}</option>
              <option value="high">{tr("project.high")}</option>
            </select>
          </Field>
          {s.format !== "film" && (
            <>
              <Field label={tr("project.pageMargin002")}>{num("pageMargin", 0, 0.2, 0.005)}</Field>
              <Field label={tr("project.panelGutter001")}>{num("pageGutter", 0, 0.1, 0.005)}</Field>
              <div />
            </>
          )}
          <Field
            label={tr("project.referenceDerivativeMaxWidth")}
            hint={`Server default ${refDefault?.maxWidth ?? 192}`}
          >
            <input
              className="input"
              type="number"
              min={16}
              max={2048}
              placeholder={String(refDefault?.maxWidth ?? 192)}
              value={s.referenceMaxWidth ?? ""}
              onChange={(e) => setS("referenceMaxWidth", e.target.value ? Number(e.target.value) : undefined)}
            />
          </Field>
          <Field
            label={tr("project.referenceDerivativeMaxHeight")}
            hint={`Server default ${refDefault?.maxHeight ?? 288}`}
          >
            <input
              className="input"
              type="number"
              min={16}
              max={2048}
              placeholder={String(refDefault?.maxHeight ?? 288)}
              value={s.referenceMaxHeight ?? ""}
              onChange={(e) => setS("referenceMaxHeight", e.target.value ? Number(e.target.value) : undefined)}
            />
          </Field>
          <p className="muted text-xs sm:col-span-3">
            {tr("project.onlySmallReferenceDerivativesAreSentWithImageReq")}{" "}
          </p>
        </section>

        <section className="card grid gap-3 p-4 sm:grid-cols-3">
          <h2 className="font-medium sm:col-span-3">{tr("project.narrationWebtoon")}</h2>
          <Field label={tr("project.narrationVoice")}>
            <select className="input" value={s.narrationVoice} onChange={(e) => setS("narrationVoice", e.target.value)}>
              {(tts.data?.voices.length
                ? tts.data.voices
                : [{ id: s.narrationVoice, name: s.narrationVoice, language: "" }]
              ).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} {v.language && `(${v.language})`}
                </option>
              ))}
            </select>
          </Field>
          <Field label={`Narration speed (${s.narrationSpeed.toFixed(2)}×)`}>
            <input
              type="range"
              min={0.5}
              max={2}
              step={0.05}
              value={s.narrationSpeed}
              onChange={(e) => setS("narrationSpeed", Number(e.target.value))}
              className="w-full"
            />
          </Field>
          <Field
            label={tr("project.narrationWordsPerPanel")}
            hint={`≈${Math.round(((s.narrationWordsPerPanel ?? 21) / 210) * 60)} s of speech per panel`}
          >
            {num("narrationWordsPerPanel", 5, 80)}
          </Field>
          <Field label={tr("project.pauseAfterNarrationMs")} hint={tr("project.silenceAfterEachNarrationSegment")}>
            {num("narrationPauseMs", 0, 5000)}
          </Field>
          <Field
            label={tr("project.pauseAtSceneChapterEndMs")}
            hint={tr("project.longerBreakAfterTheLastLineOfAScene")}
          >
            {num("sceneBreakPauseMs", 0, 10000)}
          </Field>
          <Field label={tr("project.narrationStyle")} hint={tr("project.usedForEveryChapterSoTheVoiceStaysConsistent")}>
            <input
              className="input"
              maxLength={500}
              placeholder={tr("project.eGDryWarmSecondPersonPresentTense")}
              value={s.narrationStyle ?? ""}
              onChange={(e) => setS("narrationStyle", e.target.value)}
            />
          </Field>
          <Field label={tr("project.webtoonWidthPx")}>{num("webtoonWidth", 320, 2000)}</Field>
          <Field label={tr("project.webtoonPanelGapPx")}>{num("webtoonGap", 0, 1000)}</Field>
          <Field label={tr("project.webtoonMaxChunkHeightPx")}>{num("webtoonChunkHeight", 1000, 40000)}</Field>
        </section>

        <PronunciationSection
          value={s.pronunciation ?? []}
          voice={s.narrationVoice}
          speed={s.narrationSpeed}
          onChange={(v) => setS("pronunciation", v)}
        />

        <RuntimeSection
          projectId={projectId}
          saved={data.project.settings.targetRuntime ?? null}
          value={s.targetRuntime ?? null}
          onChange={(v) => setS("targetRuntime", v)}
        />

        {s.format !== "film" && s.format !== "vertical" && (
          <LayoutLibrary projectId={projectId} value={s.layouts} onChange={(v) => setS("layouts", v)} />
        )}

        <section className="card space-y-3 p-4">
          <h2 className="font-medium">{tr("project.pageAndPanelEdges")}</h2>
          <p className="muted text-xs">{tr("project.aDecorativeEdgeForEveryPageAndForPanelBordersWav")} </p>
          <EdgePicker
            label={tr("project.pageEdge")}
            value={s.edges?.page}
            onChange={(page) => setS("edges", { ...s.edges, page })}
          />
          <EdgePicker
            label={tr("project.panelBorders")}
            value={s.edges?.panels}
            onChange={(panels) => setS("edges", { ...s.edges, panels })}
          />
        </section>

        <VideoSection
          logoUpload={`/projects/${projectId}/video-logo`}
          musicUpload={`/projects/${projectId}/video-music`}
          projectTitle={form.title}
          chapters={chapters.data}
          value={s.video}
          onChange={(v) => setS("video", v)}
        />

        <StorageSection projectId={projectId} owner={owner} />

        <PublishingSection value={s} onChange={(v) => setForm({ ...form, settings: { ...form.settings, ...v } })} />

        <section className="card space-y-3 p-4">
          <h2 className="font-medium">{tr("project.production")}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label={tr("project.referencesToGenerateInBulk")}
              hint={tr("project.mainOnlySkipsMinorCharactersAndPlacesAndPropsUse")}
            >
              <select
                className="input"
                value={s.referencePolicy ?? "all"}
                onChange={(e) => setS("referencePolicy", e.target.value as ProjectSettings["referencePolicy"])}
              >
                <option value="all">{tr("comments.all")}</option>
                <option value="main">{tr("project.mainCastAndRecurringPlacesOnly")}</option>
              </select>
            </Field>
            <Field
              label={tr("project.productionRunsSpend")}
              hint={tr("project.providerBatchesAreHalfPriceAndTakeUpTo24HoursOnl")}
            >
              <select
                className="input"
                value={s.batchPolicy ?? "interactive"}
                onChange={(e) => setS("batchPolicy", e.target.value as ProjectSettings["batchPolicy"])}
              >
                <option value="interactive">{tr("project.everythingNow")}</option>
                <option value="images">{tr("project.textNowImagesInBatches")}</option>
                <option value="hybrid">{tr("project.textInBatchesImagesNow")}</option>
                <option value="cheapest">{tr("project.everythingInBatchesCheapest")}</option>
              </select>
            </Field>
          </div>
          <SaveTemplate projectId={projectId} defaultName={data.project.title} />
          <SaveProfile projectId={projectId} defaultName={data.project.title} />
        </section>

        <LetteringSection value={s.lettering} onChange={(v) => setS("lettering", v)} />

        {/* The project's own keys, its budget and its fate are the owner's; members see the rest. */}
        {owner && (
          <>
            <ConsistencySection value={s.consistencyCheck} onChange={(v) => setS("consistencyCheck", v)} />

            <FallbackSection value={s.contentPolicyFallback} onChange={(v) => setS("contentPolicyFallback", v)} />

            <section className="card flex flex-wrap items-center gap-2 border-red-500/30 p-4">
              <h2 className="mr-auto font-medium">{tr("project.dangerZone")}</h2>
              <button type="button" className="btn-secondary" onClick={() => setConfirm("archive")}>
                {data.project.status === "archived" ? tr("project.unarchiveProject") : tr("project.archiveProject")}
              </button>
              <button type="button" className="btn-danger" onClick={() => setConfirm("trash")}>
                {tr("dashboard.moveToTrash")}{" "}
              </button>
            </section>
          </>
        )}
      </fieldset>
      <ConfirmDialog
        open={confirm !== null}
        danger={confirm === "trash"}
        title={confirm === "trash" ? tr("project.moveProjectToTrash") : tr("project.changeArchiveState")}
        confirmLabel={tr("project.confirm")}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          try {
            const action = confirm === "trash" ? "trash" : data.project.status === "archived" ? "unarchive" : "archive";
            await post(`/projects/${projectId}/status`, { action });
            await qc.invalidateQueries({ queryKey: ["projects"] });
            await qc.invalidateQueries({ queryKey: qk.project(projectId) });
            if (action === "trash") navigate({ to: "/" });
          } catch (e) {
            toast.error(e);
          }
          setConfirm(null);
        }}
      >
        {confirm === "trash"
          ? tr("project.theProjectMovesToTrashAndCanBeRestoredFromTheDas")
          : tr("project.archivedProjectsAreHiddenFromTheRecentListButSta")}
      </ConfirmDialog>
    </div>
  );
}

const FONTS = LETTERING_FONTS;
const TYPE_LABEL: Record<BubbleType, string> = {
  normal: tr("project.bubbleNormal"),
  thought: tr("project.bubbleThought"),
  shout: tr("project.bubbleShout"),
  whisper: tr("project.bubbleWhisper"),
  narration: tr("project.bubbleNarration"),
  system: tr("project.bubbleSystem"),
};

export function LetteringSection({
  value,
  onChange,
}: {
  value: LetteringDefaults | undefined;
  onChange: (v: LetteringDefaults) => void;
}) {
  const l = resolveLettering({ lettering: value });
  const cur = value ?? {};
  const setType = (t: BubbleType, p: Partial<LetteringStyle>) =>
    onChange({ ...cur, types: { ...cur.types, [t]: { ...cur.types?.[t], ...p } } });
  const setSfx = (p: Partial<SfxDefaults>) => onChange({ ...cur, sfx: { ...cur.sfx, ...p } });
  const n = (v: number, set: (v: number) => void, min: number, max: number, step = 1, label = "") => (
    <NumberInput
      className="input w-16 px-1 text-xs"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={v}
      onChange={set}
    />
  );
  const font = (v: string, set: (v: string) => void, label: string) => (
    <select className="input w-auto text-xs" aria-label={label} value={v} onChange={(e) => set(e.target.value)}>
      {FONTS.map((f) => (
        <option key={f}>{f}</option>
      ))}
    </select>
  );
  return (
    <section className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-medium">{tr("project.letteringDefaults")}</h2>
        <button type="button" className="btn-ghost text-xs" onClick={() => onChange({})}>
          {tr("project.resetToBuiltIn")}{" "}
        </button>
      </div>
      <p className="muted text-xs">{tr("project.usedForNewBubblesCaptionsAndSFXIncludingAIPlanne")} </p>
      <label className="flex items-start gap-2 rounded-lg border border-[var(--border)] p-3 text-sm">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={l.autoPlace}
          onChange={(e) => onChange({ ...cur, autoPlace: e.target.checked })}
        />
        <span>
          {tr("project.addSpeechBubblesCaptionsAndSFXAutomaticallyWhenP")}{" "}
          <span className="muted block text-xs">{tr("project.offPagesGetCleanArtworkOnlyAndPanelPromptsDontRe")} </span>
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={l.autoFit}
            onChange={(e) => onChange({ ...cur, autoFit: e.target.checked })}
          />
          {tr("project.autoFitBoxesToTheirText")}{" "}
        </label>
        <span className="flex items-center gap-2">
          {tr("project.maxBoxWidthOfPage")}{" "}
          {n(
            Math.round(l.maxWidth * 100),
            (v) => onChange({ ...cur, maxWidth: v / 100 }),
            10,
            100,
            1,
            omI18n.t("project.maxBoxWidth"),
          )}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="muted text-left">
            <tr>
              <th className="py-1 pr-2 font-normal">{tr("project.type")}</th>
              <th className="pr-2 font-normal">{tr("project.font")}</th>
              <th className="pr-2 font-normal">{tr("project.size")}</th>
              <th className="pr-2 font-normal">{tr("project.lineH")}</th>
              <th className="pr-2 font-normal">{tr("project.padding")}</th>
              <th className="pr-2 font-normal">{tr("project.align")}</th>
              <th className="pr-2 font-normal">{tr("project.fill")}</th>
              <th className="pr-2 font-normal">{tr("project.text2")}</th>
              <th className="pr-2 font-normal">{tr("project.border")}</th>
              <th className="font-normal">{tr("project.borderW")}</th>
            </tr>
          </thead>
          <tbody>
            {(Object.keys(BUILTIN_LETTERING.types) as BubbleType[]).map((t) => {
              const st = l.types[t];
              const lbl = TYPE_LABEL[t];
              return (
                <tr key={t} className="border-t border-[var(--border)]">
                  <td className="py-1 pr-2 whitespace-nowrap">{lbl}</td>
                  <td className="pr-2">
                    {font(st.font, (font) => setType(t, { font }), tr("project.letteringFontAria", { type: lbl }))}
                  </td>
                  <td className="pr-2">
                    {n(
                      st.fontSize,
                      (fontSize) => setType(t, { fontSize }),
                      8,
                      200,
                      1,
                      tr("project.letteringFontSizeAria", { type: lbl }),
                    )}
                  </td>
                  <td className="pr-2">
                    {n(
                      st.lineHeight,
                      (lineHeight) => setType(t, { lineHeight }),
                      0.8,
                      3,
                      0.05,
                      tr("project.letteringLineHeightAria", { type: lbl }),
                    )}
                  </td>
                  <td className="pr-2">
                    {n(
                      st.padding,
                      (padding) => setType(t, { padding }),
                      0,
                      200,
                      1,
                      tr("project.letteringPaddingAria", { type: lbl }),
                    )}
                  </td>
                  <td className="pr-2">
                    <select
                      className="input text-xs"
                      aria-label={tr("project.letteringAlignmentAria", { type: lbl })}
                      value={st.align}
                      onChange={(e) => setType(t, { align: e.target.value as LetteringStyle["align"] })}
                    >
                      <option value="left">{tr("project.alignLeft")}</option>
                      <option value="center">{tr("project.alignCenter")}</option>
                      <option value="right">{tr("project.alignRight")}</option>
                    </select>
                  </td>
                  <td className="pr-2">
                    <input
                      type="color"
                      aria-label={tr("project.letteringFillAria", { type: lbl })}
                      value={st.background}
                      onChange={(e) => setType(t, { background: e.target.value })}
                    />
                  </td>
                  <td className="pr-2">
                    <input
                      type="color"
                      aria-label={tr("project.letteringTextColorAria", { type: lbl })}
                      value={st.textColor}
                      onChange={(e) => setType(t, { textColor: e.target.value })}
                    />
                  </td>
                  <td className="pr-2">
                    <input
                      type="color"
                      aria-label={tr("project.letteringBorderColorAria", { type: lbl })}
                      value={st.borderColor}
                      onChange={(e) => setType(t, { borderColor: e.target.value })}
                    />
                  </td>
                  <td>
                    {n(
                      st.borderWidth,
                      (borderWidth) => setType(t, { borderWidth }),
                      0,
                      20,
                      1,
                      tr("project.letteringBorderWidthAria", { type: lbl }),
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border)] pt-3 text-xs">
        <span className="font-medium">{tr("project.soundEffects")}</span>
        {font(l.sfx.font, (f) => setSfx({ font: f }), tr("project.sfxFont"))}
        <span className="flex items-center gap-1">
          {tr("project.size")} {n(l.sfx.fontSize, (fontSize) => setSfx({ fontSize }), 8, 400, 1, tr("project.sfxSize"))}
        </span>
        <label className="flex items-center gap-1">
          {tr("project.fill")}{" "}
          <input type="color" value={l.sfx.fill} onChange={(e) => setSfx({ fill: e.target.value })} />
        </label>
        <label className="flex items-center gap-1">
          {tr("project.stroke")}{" "}
          <input type="color" value={l.sfx.stroke} onChange={(e) => setSfx({ stroke: e.target.value })} />
        </label>
        <span className="flex items-center gap-1">
          {tr("project.strokeW")}{" "}
          {n(l.sfx.strokeWidth, (strokeWidth) => setSfx({ strokeWidth }), 0, 30, 1, tr("project.sfxStrokeWidth"))}
        </span>
      </div>
    </section>
  );
}

/** Opt-in vision QA after each panel generation. Needs a vision-capable model from a saved key. */
function FallbackSection({
  value,
  onChange,
}: {
  value: ProjectSettings["contentPolicyFallback"];
  onChange: (v: NonNullable<ProjectSettings["contentPolicyFallback"]>) => void;
}) {
  const opts = useAiOptions();
  const cur = {
    enabled: true,
    credentialId: null as string | null,
    provider: null as string | null,
    model: "",
    ...value,
  };
  const creds = (opts.data?.credentials ?? []).filter((c) =>
    ["openai", "google", "meta", "openrouter", "openai_compatible", "agnes"].includes(c.kind),
  );
  const selected = cur.credentialId ?? "";
  return (
    <section className="card space-y-3 p-4">
      <h2 className="font-medium">{tr("project.contentFilterFallback")}</h2>
      <p className="muted text-xs">{tr("project.whenAnImageProvidersContentFilterBlocksAPanelRet")} </p>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={cur.enabled}
          onChange={(e) => onChange({ ...cur, enabled: e.target.checked })}
        />
        {tr("project.retryBlockedPanelsOnceOnTheFallbackProvider")}{" "}
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={tr("project.fallbackProvider")}>
          <select
            className="input"
            value={selected}
            onChange={(e) => onChange({ ...cur, credentialId: e.target.value || null, provider: null, model: "" })}
          >
            <option value="">{tr("project.selectOneOfYourKeys")}</option>
            {creds.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} {c.keyHint}
              </option>
            ))}
          </select>
        </Field>
        <Field label={tr("project.model")}>
          <input
            className="input"
            placeholder={tr("project.providerDefault")}
            value={cur.model}
            onChange={(e) => onChange({ ...cur, model: e.target.value })}
          />
        </Field>
      </div>
    </section>
  );
}

const CHECK_LABEL: Record<VisualCheck, string> = {
  headcount: tr("project.checkHeadcount"),
  identity: tr("project.checkIdentity"),
  outfit: tr("project.checkOutfit"),
  props: tr("project.checkProps"),
  location: tr("project.checkLocation"),
  expression: tr("project.checkExpression"),
  pose: tr("project.checkPose"),
  framing: tr("project.checkFraming"),
  anatomy: tr("project.checkAnatomy"),
  text: tr("project.checkText"),
  style: tr("project.checkStyle"),
  palette: tr("project.checkPalette"),
  covered_faces: tr("project.checkCoveredFaces"),
};
const CHECK_HINT: Record<VisualCheck, string> = {
  headcount: tr("project.checkHeadcountHint"),
  identity: tr("project.checkIdentityHint"),
  outfit: tr("project.checkOutfitHint"),
  props: tr("project.checkPropsHint"),
  location: tr("project.checkLocationHint"),
  expression: tr("project.checkExpressionHint"),
  pose: tr("project.checkPoseHint"),
  framing: tr("project.checkFramingHint"),
  anatomy: tr("project.checkAnatomyHint"),
  text: tr("project.checkTextHint"),
  style: tr("project.checkStyleHint"),
  palette: tr("project.checkPaletteHint"),
  covered_faces: tr("project.checkCoveredFacesHint"),
};

function ConsistencySection({
  value,
  onChange,
}: {
  value: ProjectSettings["consistencyCheck"];
  onChange: (v: NonNullable<ProjectSettings["consistencyCheck"]>) => void;
}) {
  const opts = useAiOptions();
  const cur = {
    enabled: false,
    credentialId: null as string | null,
    model: "",
    checks: {} as Partial<Record<VisualCheck, VisualCheckMode>>,
    autoFixBudgetUsd: 2,
    ...value,
  };
  const modes = visualCheckModes(cur.checks);
  const creds = (opts.data?.credentials ?? []).filter((c) =>
    [
      "openai",
      "anthropic",
      "google",
      "meta",
      "openrouter",
      "openai_compatible",
      "agnes",
      "claude_code",
      "codex",
      "chatgpt",
    ].includes(c.kind),
  );
  return (
    <section className="card space-y-3 p-4">
      <h2 className="font-medium">{tr("project.visualChecksVisionQA")}</h2>
      <p className="muted text-xs">{tr("project.afterEachPanelIsGeneratedAVisionModelLooksAtTheA")} </p>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={cur.enabled}
          onChange={(e) => onChange({ ...cur, enabled: e.target.checked })}
        />
        {tr("project.checkEveryGeneratedPanelAutomatically")}{" "}
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={tr("project.visionProvider")}>
          <select
            className="input"
            value={cur.credentialId ?? ""}
            onChange={(e) => onChange({ ...cur, credentialId: e.target.value || null })}
          >
            <option value="">{tr("project.selectOneOfYourKeys")}</option>
            {creds.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} {c.keyHint}
              </option>
            ))}
          </select>
        </Field>
        <Field label={tr("project.model")}>
          <input
            className="input"
            placeholder={tr("project.modelPlaceholder")}
            value={cur.model}
            onChange={(e) => onChange({ ...cur, model: e.target.value })}
          />
        </Field>
      </div>
      <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
        {VISUAL_CHECKS.map((k) => (
          <label key={k} className="flex items-center justify-between gap-2 text-sm" title={CHECK_HINT[k]}>
            <span>{CHECK_LABEL[k]}</span>
            <select
              className="input w-44 py-1 text-xs"
              aria-label={tr("project.checkAria", { check: CHECK_LABEL[k] })}
              value={modes[k]}
              onChange={(e) => onChange({ ...cur, checks: { ...cur.checks, [k]: e.target.value as VisualCheckMode } })}
            >
              <option value="off">{tr("series.off")}</option>
              <option value="flag">{tr("project.flagOnly")}</option>
              {/* Moving the lettering fixes a covered face; drawing the panel again does not. */}
              {k !== "covered_faces" && <option value="regenerate_once">{tr("project.regenerateOnce")}</option>}
              {k !== "covered_faces" && <option value="regenerate_budget">{tr("project.regenerateUpToBudget")}</option>}
            </select>
          </label>
        ))}
      </div>
      <Field label={tr("project.budgetForAutomaticRedrawsUSDWholeProject")}>
        <input
          className="input w-32"
          type="number"
          min={0}
          step={0.5}
          value={cur.autoFixBudgetUsd}
          onChange={(e) => onChange({ ...cur, autoFixBudgetUsd: Math.max(0, Number(e.target.value) || 0) })}
        />
      </Field>
      <p className="muted text-xs">
        {tr("project.regenerateUpToBudgetRedrawsAFailingPanelUntilItP")} {MAX_AUTO_REGENERATIONS}{" "}
        {omI18n.t("project.timesInARowWhileTheProjectsAutomaticRedrawsHaveC")}
      </p>
      {!creds.length ? (
        <p className="text-xs text-amber-600">{tr("project.addAnAPIKeyWithAVisionModelInAccountAIProvidersT")} </p>
      ) : (
        cur.enabled &&
        !cur.credentialId && <p className="text-xs text-amber-600">{tr("project.pickAKeyAboveOrChecksAreSkipped")}</p>
      )}
    </section>
  );
}

type Runtime = NonNullable<ProjectSettings["targetRuntime"]>;
type RuntimeReport = {
  totalWords: number | null;
  neededChapters: number | null;
  estimatedMinutes: number;
  chapters: {
    id: string;
    order: number;
    title: string;
    budget: { words: number; shots: number; pages: number; capped: boolean } | null;
    planned: { pages: number; panels: number };
    narrationWords: number;
    estimatedMinutes: number;
  }[];
};

/**
 * Target runtime: a length to aim for. Chapter plans then default to a page count, and narration to words per
 * panel, that land each chapter on its share; the table compares that budget with what exists so far.
 */
function RuntimeSection({
  projectId,
  saved,
  value,
  onChange,
}: {
  projectId: string;
  saved: Runtime | null;
  value: Runtime | null;
  onChange: (v: Runtime | null) => void;
}) {
  // Keyed on the saved target, so the table refreshes once an edit has been autosaved.
  const report = useQuery({
    queryKey: ["project", projectId, "runtime", JSON.stringify(saved)],
    queryFn: () => get<RuntimeReport>(`/projects/${projectId}/runtime`),
  });
  const set = (p: Partial<Runtime>) => value && onChange({ ...value, ...p });
  const n = (k: keyof Runtime, min: number, max: number, step = 1) => (
    <input
      className="input"
      type="number"
      min={min}
      max={max}
      step={step}
      value={value?.[k] ?? ""}
      onChange={(e) => e.target.value !== "" && set({ [k]: Number(e.target.value) })}
    />
  );
  return (
    <section className="card space-y-3 p-4">
      <h2 className="font-medium">{tr("project.targetRuntime")}</h2>
      <p className="muted text-xs">{tr("project.aimTheVideoAtALengthChapterPlansThenDefaultToAPa")} </p>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) =>
            onChange(
              e.target.checked ? { minutes: 30, wordsPerMinute: 150, minShotSeconds: 4, maxShotSeconds: 8 } : null,
            )
          }
        />
        {tr("project.aimForARuntime")}{" "}
      </label>
      {value && (
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label={tr("project.minutes")}>{n("minutes", 1, 600)}</Field>
          <Field label={tr("project.wordsPerMinute")} hint={tr("project.x150ForCalmNarration")}>
            {n("wordsPerMinute", 80, 260)}
          </Field>
          <Field label={tr("project.shortestShotS")}>{n("minShotSeconds", 1, 30, 0.5)}</Field>
          <Field label={tr("project.longestShotS")}>{n("maxShotSeconds", 2, 60, 0.5)}</Field>
        </div>
      )}
      {report.data && report.data.chapters.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="muted">
              <tr>
                <th className="py-1 pr-2">{tr("route.chapter")}</th>
                {saved && <th className="py-1 pr-2">{tr("project.budget2")}</th>}
                <th className="py-1 pr-2">{tr("project.planned")}</th>
                <th className="py-1 pr-2">{tr("route.narration")}</th>
              </tr>
            </thead>
            <tbody>
              {report.data.chapters.map((c) => (
                <tr key={c.id} className="border-t border-[var(--border)]">
                  <td className="max-w-48 truncate py-1 pr-2">
                    {c.order}. {c.title}
                  </td>
                  {saved && (
                    <td className="py-1 pr-2">
                      {c.budget ? `${c.budget.words} words · ${c.budget.shots} shots · ${c.budget.pages} pages` : "—"}
                      {c.budget?.capped && (
                        <span className="block text-amber-600" title={tr("project.aChapterPlanHoldsAtMost60Pages")}>
                          {tr("project.moreThanOnePlanHoldsSplitThisChapterOrLengthenTh")}{" "}
                        </span>
                      )}
                    </td>
                  )}
                  <td className="py-1 pr-2">
                    {c.planned.pages} {omI18n.t("project.pages")} {c.planned.panels} {omI18n.t("pages.nounPanels")}
                  </td>
                  <td className="py-1 pr-2">
                    {c.narrationWords} {omI18n.t("project.words")}
                    {c.estimatedMinutes} {omI18n.t("project.min")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {report.data.neededChapters && report.data.chapters.length < report.data.neededChapters && (
            <p className="mt-2 rounded-md bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300">
              {tr("project.thisLengthNeedsAbout")} {report.data.neededChapters}{" "}
              {omI18n.t("project.chaptersSoThatEachFitsOneChapterPlanTheProjectHa")} {report.data.chapters.length}
              {omI18n.t("project.analyseTheStoryAgainTheAnalysisNowAimsForThatMan")}
            </p>
          )}
          <p className="muted mt-2 text-xs">
            {tr("project.narrationSoFarAddsUpToAbout")}{" "}
            <strong>
              {report.data.estimatedMinutes} {omI18n.t("project.min")}
            </strong>
            {saved ? ` of the ${saved.minutes} min target` : ""}.
          </p>
        </div>
      )}
    </section>
  );
}

/** Save this project's setup as a template for new projects (the story, cast and files stay here). */
function SaveTemplate({ projectId, defaultName }: { projectId: string; defaultName: string }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap items-end gap-2 border-t border-[var(--border)] pt-3">
      <Field label={tr("project.saveAsTemplate")} hint={tr("project.typeFormatStyleAndSettingsNewProjectsCanStartFro")}>
        <input className="input" placeholder={defaultName} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <button
        type="button"
        className="btn-secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await post(`/projects/${projectId}/template`, { name: name.trim() || defaultName });
            await qc.invalidateQueries({ queryKey: ["production-presets"] });
            toast.success(tr("project.templateSavedItIsOfferedWhenYouCreateAProject"));
            setName("");
          } catch (e) {
            toast.error(e);
          } finally {
            setBusy(false);
          }
        }}
      >
        {tr("project.saveTemplate")}{" "}
      </button>
    </div>
  );
}

/** Save this project's channel settings as a channel profile: its voice, look, branding and rules, not its setup. */
function SaveProfile({ projectId, defaultName }: { projectId: string; defaultName: string }) {
  const [name, setName] = useState("");
  const save = useAction(() => post(`/projects/${projectId}/channel-profile`, { name: name.trim() || defaultName }), {
    invalidate: [["channel-profiles"]],
    success: omI18n.t("project.profileSavedEditItUnderProfilesOrStartANewProjec"),
    onSuccess: () => setName(""),
  });
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field
        label={tr("project.saveAsChannelProfile")}
        hint={tr("project.voiceQualityRuntimeVideoBrandingAndLogoThumbnail")}
      >
        <input className="input" placeholder={defaultName} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <button type="button" className="btn-secondary" disabled={save.isPending} onClick={() => save.mutate()}>
        {tr("project.saveProfile")}{" "}
      </button>
    </div>
  );
}
