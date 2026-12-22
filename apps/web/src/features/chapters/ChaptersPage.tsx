import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { FileText, Plus } from "lucide-react";
import { useState } from "react";
import { get, post } from "../../api/client.ts";
import { qk, useAction } from "../../api/hooks.ts";
import type { ChapterListItem } from "../../api/types.ts";
import { EmptyState, ErrorBox, Modal, PageHeader, Spinner, StatusChip } from "../../components/ui.tsx";
import { formatNumber } from "../../i18n/format.ts";
import { currentLang, t } from "../../i18n/index.tsx";
import { statusLabel } from "../../i18n/labels.ts";
import { ChapterBatchChip } from "../generation/BatchStatus.tsx";
import { useProjectId } from "../project/ProjectLayout.tsx";
import { DeleteChapterButton } from "./DeleteChapterButton.tsx";
import { PlanButton } from "./PlanButton.tsx";

export function NarrationCoverage({ stats: s }: { stats: NonNullable<ChapterListItem["stats"]> }) {
  if (!s.panels) return null;
  if (!s.narration)
    return <span className="chip bg-amber-500/15 text-amber-600 dark:text-amber-300">{t("chapters.noNarration")}</span>;
  const pct = Math.round((Math.min(s.narratedPanels, s.panels) / s.panels) * 100);
  return (
    <span
      className={
        pct < 90 ? "chip bg-amber-500/15 text-amber-600 dark:text-amber-300" : "chip bg-emerald-500/15 text-emerald-600"
      }
      title={t("chapters.panelsWithAtLeastOneNarrationLine")}
    >
      {t("chapters.narrationCovers")} {pct}
      {t("chapters.ofPanels")}
    </span>
  );
}

export function ChaptersPage() {
  const projectId = useProjectId();
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: qk.chapters(projectId),
    queryFn: () => get<{ chapters: ChapterListItem[] }>(`/projects/${projectId}/chapters`),
  });
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ title: "", summary: "", sourceExcerpt: "" });
  const create = useAction(() => post(`/projects/${projectId}/chapters`, form), {
    invalidate: [qk.chapters(projectId)],
    success: t("chapters.chapterCreated"),
    onSuccess: () => {
      setCreating(false);
      setForm({ title: "", summary: "", sourceExcerpt: "" });
    },
  });

  return (
    <div className="p-6">
      <PageHeader
        title={t("project.statChapters")}
        subtitle={t("chapters.chapterScenePagePanelPlanning")}
        actions={
          <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
            <Plus className="size-4" /> {t("chapters.newChapter")}{" "}
          </button>
        }
      />
      <ErrorBox error={error} onRetry={() => refetch()} />
      {isLoading && <Spinner className="size-6" />}
      {data && !data.chapters.length && (
        <EmptyState icon={<FileText className="size-8" />} title={t("chapters.noChaptersYet")}>
          {t("chapters.applyAStoryAnalysisToCreateChaptersOrAddOneManua")}{" "}
        </EmptyState>
      )}
      <div className="space-y-3">
        {data?.chapters.map((ch) => {
          const s = ch.stats;
          return (
            <div key={ch.id} className="card flex flex-wrap items-start gap-4 p-4">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[var(--panel-2)] font-semibold">
                {ch.order}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to="/projects/$projectId/chapters/$chapterId"
                    params={{ projectId, chapterId: ch.id }}
                    className="font-medium hover:underline"
                  >
                    {ch.title}
                  </Link>
                  <StatusChip
                    status={ch.planStatus}
                    label={t("chapters.planStatus", { status: statusLabel(ch.planStatus, currentLang()) })}
                  />
                  {!ch.hasPlan && <span className="muted text-xs">{t("chapters.notPlanned")}</span>}
                  <ChapterBatchChip projectId={projectId} chapterId={ch.id} />
                </div>
                <p className="muted mt-1 line-clamp-2 text-sm">{ch.summary || t("chapters.noSummary")}</p>
                {s && (
                  <div className="muted mt-2 flex flex-wrap gap-3 text-xs">
                    <span>
                      {s.scenes} {t("chapters.scenes2")}
                    </span>
                    <span>
                      {s.pages} {t("chapters.pages")}
                    </span>
                    <span>
                      {s.ready}/{s.panels} {t("chapters.panelsWithArt")}
                    </span>
                    <span>
                      {s.narration} {t("chapters.narrationLines")}
                    </span>
                    <NarrationCoverage stats={s} />
                    <span>{t("chapters.sourceChars", { count: formatNumber(ch.sourceLength, currentLang()) })}</span>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <PlanButton
                  projectId={projectId}
                  chapterId={ch.id}
                  hasPages={(s?.pages ?? 0) > 0}
                  label={s?.pages ? t("chapters.replan") : t("chapters.planChapter")}
                />
                <Link
                  to="/projects/$projectId/pages"
                  params={{ projectId }}
                  search={{ chapterId: ch.id }}
                  className="btn-secondary"
                >
                  {t("project.statPages")}{" "}
                </Link>
                <Link
                  to="/projects/$projectId/narration"
                  params={{ projectId }}
                  search={{ chapterId: ch.id }}
                  className="btn-secondary"
                >
                  {t("project.stageNarration")}{" "}
                </Link>
                <DeleteChapterButton projectId={projectId} chapter={ch} stats={s} />
              </div>
            </div>
          );
        })}
      </div>
      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title={t("chapters.newChapter")}
        wide
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setCreating(false)}>
              {t("common.cancel")}{" "}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={!form.title.trim() || create.isPending}
              onClick={() => create.mutate()}
            >
              {t("series.create")}{" "}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <label className="block">
            <span className="label">{t("series.title")}</span>
            <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </label>
          <label className="block">
            <span className="label">{t("world.styleSummary")}</span>
            <textarea
              className="input min-h-16"
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="label">{t("chapters.sourceTextUsedForPlanning")}</span>
            <textarea
              className="input min-h-48"
              value={form.sourceExcerpt}
              onChange={(e) => setForm({ ...form, sourceExcerpt: e.target.value })}
            />
          </label>
        </div>
      </Modal>
    </div>
  );
}
