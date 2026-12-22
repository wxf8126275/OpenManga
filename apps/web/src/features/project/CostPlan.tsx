import { useQuery } from "@tanstack/react-query";
import { post } from "../../api/client.ts";
import { ErrorBox, fmt, Spinner } from "../../components/ui.tsx";
import * as omI18n from "../../i18n/index.tsx";
import { t as tr } from "../../i18n/index.tsx";

type Usd = number | null;
type ChapterRow = {
  id: string;
  order: number;
  title: string;
  estimated: boolean;
  panels: number;
  plan: { needed: boolean; usd: Usd };
  prompts: { pages: number; usd: Usd };
  art: { panels: number; usd: Usd; batched: boolean };
  narration: { needed: boolean; usd: Usd };
  audio: { segments: number; seconds: number };
  storageBytes: number;
  usd: Usd;
};
export type CostPlanData = {
  models: { text: { model: string; free?: boolean } | null; image: { model: string } | null };
  project: {
    analysis: { needed: boolean; usd: Usd };
    references: { count: number; estimated: boolean; usd: Usd; batched: boolean };
    thumbnail: { needed: boolean; usd: Usd };
    youtube: { needed: boolean; usd: Usd };
  };
  chapters: ChapterRow[];
  totals: {
    usd: Usd;
    nowUsd: Usd;
    batchedUsd: Usd;
    storageBytes: number;
    panelsToDraw: number;
    estimatedChapters: number;
  };
  budget: { limitUsd: number | null; spentUsd: number; remainingUsd: number | null };
  warnings: string[];
};

const usd = (v: Usd) => (v === null ? omI18n.t("project.priceUnknown") : fmt.usd(v));

/**
 * What a production run with these options would still do and cost, before it starts: totals, what runs now and
 * what waits for a half-price batch, the disk it will take, the budget left, and a table per chapter.
 */
export function CostPlan({ projectId, body }: { projectId: string; body: Record<string, unknown> }) {
  const plan = useQuery({
    queryKey: ["cost-plan", projectId, JSON.stringify(body)],
    queryFn: () => post<CostPlanData>(`/projects/${projectId}/production-runs/estimate`, body),
    staleTime: 30_000,
  });
  if (plan.isLoading)
    return (
      <p className="muted flex items-center gap-2 text-xs">
        <Spinner className="size-3" /> {tr("project.pricingTheRun")}{" "}
      </p>
    );
  if (plan.error) return <ErrorBox error={plan.error} onRetry={() => plan.refetch()} />;
  const d = plan.data!;
  const t = d.totals;
  const over = t.usd !== null && d.budget.remainingUsd !== null && t.usd > d.budget.remainingUsd;
  return (
    <section aria-label={tr("project.costPlan")} className="space-y-2 rounded-lg border border-[var(--border)] p-3">
      <p className="text-sm">
        {tr("project.about")} <strong>{usd(t.usd)}</strong>
        {t.batchedUsd ? (
          <>
            {" "}
            · {usd(t.nowUsd)} now, {usd(t.batchedUsd)} {omI18n.t("project.inAHalfPriceBatchResultsCanTakeUpToADay")}
          </>
        ) : null}{" "}
        · {fmt.bytes(t.storageBytes)} {omI18n.t("project.ofNewFiles")} {t.panelsToDraw}{" "}
        {omI18n.t("project.panelSToDraw")}
      </p>
      <p className={over ? "text-xs text-amber-700 dark:text-amber-300" : "muted text-xs"}>
        {tr("project.budget")}{" "}
        {d.budget.limitUsd === null
          ? tr("project.noCap")
          : `${fmt.usd(d.budget.remainingUsd)} left of ${fmt.usd(d.budget.limitUsd)}`}
        {t.estimatedChapters > 0 &&
          ` · ${t.estimatedChapters} chapter(s) not planned yet: their panels are estimated, so the total is too`}
        {d.models.text?.free && " · text answers pasted by you: free"}
      </p>
      {d.warnings.map((w) => (
        <p key={w} className="text-xs text-amber-700 dark:text-amber-300">
          {w}
        </p>
      ))}
      <details>
        <summary className="cursor-pointer text-xs font-medium">{tr("project.byChapter")}</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[34rem] text-xs">
            <thead className="muted text-left">
              <tr>
                <th className="py-1 pr-2">{tr("route.chapter")}</th>
                <th className="py-1 pr-2 text-right">{tr("project.plan")}</th>
                <th className="py-1 pr-2 text-right">{tr("project.prompts")}</th>
                <th className="py-1 pr-2 text-right">{tr("project.art")}</th>
                <th className="py-1 pr-2 text-right">{tr("route.narration")}</th>
                <th className="py-1 pr-2 text-right">{tr("project.audio")}</th>
                <th className="py-1 text-right">{tr("project.total")}</th>
              </tr>
            </thead>
            <tbody>
              {[
                [tr("project.analysisCost"), d.project.analysis.needed, d.project.analysis.usd],
                [
                  tr("project.referencesCost", {
                    count: d.project.references.count,
                    suffix: d.project.references.estimated ? tr("project.estimatedComma") : "",
                  }),
                  d.project.references.count > 0,
                  d.project.references.usd,
                ],
                [tr("project.thumbnailCost"), d.project.thumbnail.needed, d.project.thumbnail.usd],
                [tr("project.youtubeTextCost"), d.project.youtube.needed, d.project.youtube.usd],
              ]
                .filter(([, needed]) => needed)
                .map(([label, , v]) => (
                  <tr key={String(label)} className="border-t border-[var(--border)]">
                    <td className="py-1 pr-2" colSpan={6}>
                      {label}
                    </td>
                    <td className="py-1 text-right tabular-nums">{usd(v as Usd)}</td>
                  </tr>
                ))}
              {d.chapters.map((c) => (
                <tr key={c.id} className="border-t border-[var(--border)]">
                  <td className="py-1 pr-2">
                    {tr("comments.chapterNumber", { order: c.order })} {c.title}
                    {c.estimated && <span className="muted"> · {tr("project.estimated")}</span>}
                  </td>
                  <td className="py-1 pr-2 text-right tabular-nums">{c.plan.needed ? usd(c.plan.usd) : "—"}</td>
                  <td className="py-1 pr-2 text-right tabular-nums">
                    {c.prompts.pages
                      ? `${tr("project.pagesAbbrev", { count: c.prompts.pages })} · ${usd(c.prompts.usd)}`
                      : "—"}
                  </td>
                  <td className="py-1 pr-2 text-right tabular-nums">
                    {c.art.panels
                      ? `${c.art.panels} · ${usd(c.art.usd)}${c.art.batched ? ` ${tr("project.batchSuffix")}` : ""}`
                      : "—"}
                  </td>
                  <td className="py-1 pr-2 text-right tabular-nums">
                    {c.narration.needed ? usd(c.narration.usd) : "—"}
                  </td>
                  <td className="py-1 pr-2 text-right tabular-nums" title={tr("project.voicedLocallyNothingIsSpent")}>
                    {c.audio.segments
                      ? tr("project.durationMinutes", { count: Math.round(c.audio.seconds / 60) })
                      : "—"}
                  </td>
                  <td className="py-1 text-right font-medium tabular-nums">{usd(c.usd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
