import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { get, post } from "../../api/client.ts";
import type { JobDetail, StoryAnalysisRow, StylePresetRow } from "../../api/types.ts";
import { clsx, ErrorBox, Field, PageHeader, Spinner } from "../../components/ui.tsx";
import { currentLang, t as tr } from "../../i18n/index.tsx";
import { productionPresetCopy, stylePresetName } from "../../i18n/labels.ts";
import { AiChip, useAiBody } from "../ai/AiPicker.tsx";
import { useProfiles } from "../profiles/ApplyProfile.tsx";
import { AnalysisReview } from "../story/AnalysisReview.tsx";

const TYPES = [
  { value: "manhwa", label: tr("labels.stylePreset.manhwa") },
  { value: "manga", label: tr("dashboard.manga") },
  { value: "webtoon", label: tr("dashboard.webtoon") },
  { value: "comic", label: tr("dashboard.comic") },
  { value: "illustrated_story", label: tr("dashboard.illustratedStory") },
] as const;
const INPUT_KINDS = [
  { value: "story", label: tr("route.story") },
  { value: "chapter", label: tr("route.chapter") },
  { value: "outline", label: tr("dashboard.outline") },
  { value: "screenplay", label: tr("dashboard.screenplay") },
  { value: "idea", label: tr("dashboard.idea") },
] as const;
const STEPS = [
  tr("dashboard.stepProject"),
  tr("dashboard.stepStory"),
  tr("dashboard.stepAnalysis"),
  tr("dashboard.stepReview"),
];

export function NewProjectWizard() {
  const aiText = useAiBody("text");
  const navigate = useNavigate();
  const qc = useQueryClient();
  const presets = useQuery({
    queryKey: ["style-presets"],
    queryFn: () => get<{ presets: StylePresetRow[] }>("/style-presets"),
  });
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState({
    title: "",
    description: "",
    projectType: "manhwa",
    language: "en",
    readingDirection: "",
    colorMode: "full_color",
    stylePresetKey: "manhwa",
    customStyle: "",
    format: "comic",
  });
  const [story, setStory] = useState({ inputKind: "story", title: "", content: "" });
  // A production preset or saved template seeds the fields below and, on creation, the project's settings.
  const production = useQuery({
    queryKey: ["production-presets"],
    queryFn: () =>
      get<{
        presets: {
          key: string;
          name: string;
          description: string;
          projectType: string;
          format: string;
          stylePresetKey: string;
          colorMode: string;
        }[];
        templates: {
          id: string;
          name: string;
          projectType: string;
          format: string;
          stylePresetKey?: string | null;
          customStyle: string;
          colorMode: string;
          language: string;
          readingDirection?: string;
        }[];
      }>("/production-presets"),
  });
  const [preset, setPreset] = useState<string | null>(null);
  /** Selects a preset or "template:<id>" and fills the fields it sets; unknown keys (a deleted template) do nothing. */
  const choosePreset = (key: string | null) => {
    setPreset(key);
    const p = production.data?.presets.find((x) => x.key === key);
    const t = production.data?.templates.find((x) => `template:${x.id}` === key);
    if (p)
      setDetails((d) => ({
        ...d,
        projectType: p.projectType,
        format: p.format,
        stylePresetKey: p.stylePresetKey,
        colorMode: p.colorMode,
      }));
    else if (t)
      setDetails((d) => ({
        ...d,
        projectType: t.projectType,
        format: t.format,
        stylePresetKey: t.stylePresetKey ?? d.stylePresetKey,
        customStyle: t.customStyle,
        colorMode: t.colorMode,
        language: t.language,
        readingDirection: t.readingDirection ?? "",
      }));
    else setPreset(null);
  };
  // A channel profile goes on top: its voice, branding and rules are copied in at creation, after its preset.
  const profiles = useProfiles();
  const search = useSearch({ strict: false }) as { profile?: string };
  const [profileId, setProfileId] = useState<string | null>(null);
  const chooseProfile = (id: string | null) => {
    const pr = profiles.data?.profiles.find((x) => x.id === id);
    setProfileId(pr?.id ?? null);
    if (pr?.preset) choosePreset(pr.preset);
  };
  // Profiles → New project arrives with ?profile=; it is chosen once both lists have loaded.
  useEffect(() => {
    if (search.profile && profiles.data && production.data && profileId === null) chooseProfile(search.profile);
  }, [profiles.data, production.data]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [analysisId, setAnalysisId] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const job = useQuery({
    queryKey: ["job", jobId],
    queryFn: () => get<JobDetail>(`/generations/${jobId}`),
    enabled: Boolean(jobId),
    refetchInterval: (q) =>
      q.state.data && ["completed", "failed", "cancelled"].includes(q.state.data.job.status) ? false : 1500,
  });
  const analysis = useQuery({
    queryKey: ["analysis", analysisId, job.data?.job.status],
    queryFn: () => get<{ analysis: StoryAnalysisRow }>(`/story-analyses/${analysisId}`),
    enabled: Boolean(analysisId) && job.data?.job.status === "completed",
  });

  const setD = (k: keyof typeof details) => (e: { target: { value: string } }) =>
    setDetails((d) => ({ ...d, [k]: e.target.value }));

  const createAndAnalyze = async (analyze: boolean) => {
    setBusy(true);
    setError(null);
    try {
      let pid = projectId;
      if (!pid) {
        const r = await post<{ project: { id: string } }>("/projects", {
          ...details,
          // "film-9:16" is a film project of vertical shots.
          ...(details.format === "film-9:16" ? { format: "film", filmFrame: "9:16" } : {}),
          ...(preset ? { preset } : {}),
          ...(profileId ? { profileId } : {}),
          readingDirection: details.readingDirection || undefined,
          story: story.content.trim()
            ? { content: story.content, inputKind: story.inputKind, title: story.title }
            : undefined,
        });
        pid = r.project.id;
        setProjectId(pid);
        await qc.invalidateQueries({ queryKey: ["projects"] });
      }
      if (!analyze || !story.content.trim()) {
        navigate({ to: "/projects/$projectId", params: { projectId: pid } });
        return;
      }
      const s = await get<{ latest: { id: string } }>(`/projects/${pid}/story`);
      const a = await post<{ job: { id: string }; analysis: { id: string } }>(
        `/story-revisions/${s.latest.id}/analyze`,
        aiText(),
      );
      setJobId(a.job.id);
      setAnalysisId(a.analysis.id);
      setStep(2);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const status = job.data?.job.status;
  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6">
      <PageHeader
        title={tr("route.newProject")}
        subtitle={tr("dashboard.youCanInterveneAtEveryStageNothingIsOneClickOrIr")}
      />
      <ol className="mb-6 flex flex-wrap gap-2" aria-label={tr("dashboard.wizardSteps")}>
        {STEPS.map((s, i) => (
          <li
            key={s}
            className={clsx(
              "chip px-3 py-1 text-xs",
              i === step ? "bg-accent-600 text-white" : i < step ? "bg-accent-600/20" : "bg-[var(--panel-2)] muted",
            )}
            aria-current={i === step ? "step" : undefined}
          >
            {i + 1}. {s}
          </li>
        ))}
      </ol>
      <ErrorBox error={error} />

      {step === 0 && (
        <div className="card space-y-4 p-5">
          {profiles.data && (
            <Field
              label={tr("series.channelProfile")}
              hint={
                <>
                  {tr("dashboard.whoPublishesItNarratorBrandingAndLogoThumbnailAn")}{" "}
                  <Link to="/profiles" className="text-accent-500 hover:underline">
                    {tr("dashboard.manageProfiles")}{" "}
                  </Link>
                </>
              }
            >
              <select className="input" value={profileId ?? ""} onChange={(e) => chooseProfile(e.target.value || null)}>
                <option value="">{tr("series.none")}</option>
                {profiles.data.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {production.data && (
            <fieldset>
              <legend className="label">{tr("dashboard.startFrom")}</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  aria-pressed={!preset}
                  className={clsx("card p-3 text-left text-sm", !preset && "ring-2 ring-accent-500")}
                  onClick={() => choosePreset(null)}
                >
                  <div className="font-medium">{tr("dashboard.blank")}</div>
                  <div className="muted text-xs">{tr("dashboard.chooseEverythingBelowYourself")}</div>
                </button>
                {production.data.presets.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    aria-pressed={preset === p.key}
                    className={clsx("card p-3 text-left text-sm", preset === p.key && "ring-2 ring-accent-500")}
                    onClick={() => choosePreset(p.key)}
                  >
                    <div className="font-medium">{productionPresetCopy(p, currentLang()).name}</div>
                    <div className="muted text-xs">{productionPresetCopy(p, currentLang()).description}</div>
                  </button>
                ))}
                {production.data.templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={preset === `template:${t.id}`}
                    className={clsx(
                      "card p-3 text-left text-sm",
                      preset === `template:${t.id}` && "ring-2 ring-accent-500",
                    )}
                    onClick={() => choosePreset(`template:${t.id}`)}
                  >
                    <div className="font-medium">{t.name}</div>
                    <div className="muted text-xs">
                      {tr("dashboard.yourTemplate")} {t.format} · {t.projectType}
                    </div>
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tr("series.title")}>
              <input
                className="input"
                value={details.title}
                onChange={setD("title")}
                required
                autoFocus
                maxLength={200}
              />
            </Field>
            <Field
              label={tr("dashboard.format")}
              hint={
                details.format === "film"
                  ? tr("dashboard.everyPageIsOneFullFrame169ShotPlannedAsAShotList")
                  : details.format === "film-9:16"
                    ? "Every page is one full-frame vertical 9:16 shot, planned and drawn tall for Shorts and phones, and rendered vertical without cropping. Can't be changed once pages exist."
                    : details.format === "vertical"
                      ? "One continuous scrolling column, one full-width panel at a time, with dialogue and captions. You author what happens between panels — a gap, no gap, an overlap or a fade. Can't be changed once pages exist."
                      : "Comic pages with 1–5 panels, lettering and page/PDF/webtoon exports."
              }
            >
              <select className="input" value={details.format} onChange={setD("format")}>
                <option value="comic">{tr("dashboard.comicPages")}</option>
                <option value="vertical">{tr("dashboard.verticalScrollManhwaStrip")}</option>
                <option value="film">{tr("dashboard.narratedVideo169Shots")}</option>
                <option value="film-9:16">{tr("dashboard.narratedVerticalVideo916Shots")}</option>
              </select>
            </Field>
            <Field label={tr("dashboard.projectType")}>
              <select className="input" value={details.projectType} onChange={setD("projectType")}>
                {TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={tr("common.language")}>
              <input className="input" value={details.language} onChange={setD("language")} maxLength={16} />
            </Field>
            <Field
              label={tr("dashboard.readingDirection")}
              hint={tr("dashboard.defaultMangaRTLWebtoonVerticalOthersLTR")}
            >
              <select className="input" value={details.readingDirection} onChange={setD("readingDirection")}>
                <option value="">{tr("dashboard.defaultForType")}</option>
                <option value="ltr">{tr("dashboard.leftToRight")}</option>
                <option value="rtl">{tr("dashboard.rightToLeft")}</option>
                <option value="vertical">{tr("dashboard.verticalScroll")}</option>
              </select>
            </Field>
            <Field label={tr("dashboard.colorMode")}>
              <select className="input" value={details.colorMode} onChange={setD("colorMode")}>
                <option value="full_color">{tr("dashboard.fullColor")}</option>
                <option value="grayscale">{tr("dashboard.grayscale")}</option>
                <option value="bw_manga">{tr("dashboard.blackWhiteManga")}</option>
              </select>
            </Field>
          </div>
          <Field label={tr("dashboard.description")}>
            <textarea
              className="input min-h-16"
              value={details.description}
              onChange={setD("description")}
              maxLength={5000}
            />
          </Field>
          <div>
            <span className="label">{tr("dashboard.defaultArtStyle")}</span>
            {presets.isLoading && <Spinner />}
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {presets.data?.presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setDetails((d) => ({ ...d, stylePresetKey: p.key }))}
                  className={clsx(
                    "rounded-lg border p-3 text-left text-sm",
                    details.stylePresetKey === p.key
                      ? "border-accent-500 bg-accent-600/10"
                      : "border-[var(--border)] hover:bg-[var(--panel-2)]",
                  )}
                  aria-pressed={details.stylePresetKey === p.key}
                >
                  <div className="font-medium">{stylePresetName(p, currentLang())}</div>
                  <div className="muted mt-0.5 line-clamp-2 text-xs">{p.definition.summary}</div>
                </button>
              ))}
            </div>
          </div>
          <Field label={tr("dashboard.customStyleNotesOptional")}>
            <textarea
              className="input min-h-14"
              value={details.customStyle}
              onChange={setD("customStyle")}
              placeholder={tr("dashboard.eGMutedTealPaletteHeavyRainAtmosphereThinLineart")}
            />
          </Field>
          <div className="flex justify-end">
            <button type="button" className="btn-primary" disabled={!details.title.trim()} onClick={() => setStep(1)}>
              {tr("dashboard.next")} <ArrowRight className="size-4" />
            </button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="card space-y-4 p-5">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={tr("dashboard.inputKind")}>
            {INPUT_KINDS.map((k) => (
              // biome-ignore lint/a11y/useSemanticElements: styled segmented control with radio semantics
              <button
                key={k.value}
                type="button"
                role="radio"
                aria-checked={story.inputKind === k.value}
                onClick={() => setStory((s) => ({ ...s, inputKind: k.value }))}
                className={clsx("btn", story.inputKind === k.value ? "bg-accent-600 text-white" : "btn-secondary")}
              >
                {k.label}
              </button>
            ))}
          </div>
          <Field label={tr("dashboard.titleOptional")}>
            <input
              className="input"
              value={story.title}
              onChange={(e) => setStory((s) => ({ ...s, title: e.target.value }))}
            />
          </Field>
          <Field
            label={`Paste your ${story.inputKind}`}
            hint={`${story.content.length.toLocaleString()} characters · stored as revision 1, never overwritten`}
          >
            <textarea
              className="input min-h-80 font-mono text-sm leading-relaxed"
              value={story.content}
              onChange={(e) => setStory((s) => ({ ...s, content: e.target.value }))}
              placeholder={tr("dashboard.chapter11010WooJinClimbedOntoTheRooftopInTheRain")}
            />
          </Field>
          <div className="flex flex-wrap justify-between gap-2">
            <button type="button" className="btn-secondary" onClick={() => setStep(0)}>
              <ArrowLeft className="size-4" /> {tr("dashboard.back")}{" "}
            </button>
            <div className="flex items-center gap-2">
              <AiChip cap="text" />
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => createAndAnalyze(false)}>
                {tr("dashboard.createWithoutAnalysis")}{" "}
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={busy || !story.content.trim()}
                onClick={() => createAndAnalyze(true)}
              >
                {busy ? <Spinner /> : <Sparkles className="size-4" />} {tr("dashboard.createAnalyze")}{" "}
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="card space-y-4 p-5">
          {(!status || status === "queued" || status === "processing") && (
            <div className="flex items-center gap-3">
              <Spinner className="size-5" />
              <div>
                <div className="font-medium">{tr("dashboard.analyzingStory")}</div>
                <div className="muted text-sm">
                  {tr("dashboard.extractingGenreCastWithAliasResolutionWorldLocat")} {status ?? "queued"}
                </div>
              </div>
            </div>
          )}
          {status === "failed" && (
            <>
              <ErrorBox
                error={new Error(job.data?.job.failureReason ?? tr("dashboard.analysisFailed"))}
                title={tr("dashboard.storyAnalysisFailed")}
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={async () => {
                    try {
                      const r = await post<{ job: { id: string } }>(`/generations/${jobId}/retry`);
                      setJobId(r.job.id);
                    } catch (e) {
                      setError(e);
                    }
                  }}
                >
                  {tr("dashboard.retryAnalysis")}{" "}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => projectId && navigate({ to: "/projects/$projectId/story", params: { projectId } })}
                >
                  {tr("dashboard.editStory")}{" "}
                </button>
              </div>
            </>
          )}
          {status === "completed" && analysis.data && (
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm">{tr("dashboard.analysisCompleteReviewAndEditTheExtractedDataBef")}</div>
              <button type="button" className="btn-primary" onClick={() => setStep(3)}>
                {tr("dashboard.review")} <ArrowRight className="size-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {step === 3 && analysis.data && projectId && (
        <AnalysisReview
          analysis={analysis.data.analysis}
          projectId={projectId}
          onApplied={() => navigate({ to: "/projects/$projectId", params: { projectId } })}
        />
      )}
    </div>
  );
}
