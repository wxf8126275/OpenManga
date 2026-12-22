import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Cpu, RotateCcw, XCircle } from "lucide-react";
import { useState } from "react";
import { get, post } from "../../api/client.ts";
import { qk, useAction } from "../../api/hooks.ts";
import type { JobListItem } from "../../api/types.ts";
import { AssetImage, EmptyState, ErrorBox, fmt, PageHeader, Pager, Spinner, StatusChip } from "../../components/ui.tsx";
import { t } from "../../i18n/index.tsx";
import { useProjectId } from "../project/ProjectLayout.tsx";
import { ActiveBatches } from "./BatchStatus.tsx";
import { JOB_STATUSES, KIND_LABELS, kindLabel, ProgressBar } from "./shared.tsx";

type ListResponse = { jobs: JobListItem[]; counts: Record<string, number>; total: number };
const PAGE = 50;

export function GenerationPage() {
  const projectId = useProjectId();
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [page, setPage] = useState(0);
  const filter = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPage(0);
  };
  const setStatusAt = filter(setStatus);
  const setKindAt = filter(setKind);

  const q = useQuery({
    queryKey: [...qk.generations(projectId), status, kind, page],
    queryFn: () => {
      const p = new URLSearchParams({ limit: String(PAGE), offset: String(page * PAGE) });
      if (status) p.set("status", status);
      if (kind) p.set("kind", kind);
      return get<ListResponse>(`/projects/${projectId}/generations?${p}`);
    },
    placeholderData: keepPreviousData,
    refetchInterval: (query) => {
      const c = query.state.data?.counts;
      // Live events refresh the list; this only covers a dropped event stream.
      return c && (c.queued ?? 0) + (c.processing ?? 0) > 0 ? 15_000 : false;
    },
  });

  const cancel = useAction((id: string) => post<{ result: string }>(`/generations/${id}/cancel`), {
    invalidate: [qk.generations(projectId)],
    success: (r) =>
      r.result === "cancel_requested"
        ? t("generation.cancellationRequestedRunningOutputWillNotBeActiv")
        : t("generation.jobCancelled"),
  });
  const retry = useAction((id: string) => post(`/generations/${id}/retry`), {
    invalidate: [qk.generations(projectId)],
    success: t("generation.retryQueued"),
  });

  const counts = q.data?.counts ?? {};
  const jobs = q.data?.jobs ?? [];
  const pager = (className?: string) => (
    <Pager
      page={page}
      size={PAGE}
      total={q.data?.total ?? 0}
      onPage={setPage}
      busy={q.isPlaceholderData}
      className={className}
    />
  );
  const total =
    (counts.queued ?? 0) +
    (counts.awaiting_input ?? 0) +
    (counts.processing ?? 0) +
    (counts.completed ?? 0) +
    (counts.failed ?? 0) +
    (counts.cancelled ?? 0);
  const done = (counts.completed ?? 0) + (counts.failed ?? 0) + (counts.cancelled ?? 0);

  return (
    <div className="mx-auto max-w-6xl p-6">
      <PageHeader title={t("route.generation")} subtitle={t("generation.everyAICallWhatItWasSentWhatItCost")} />
      <ActiveBatches projectId={projectId} className="mb-4" />
      <div className="card mb-4 p-4">
        <div className="mb-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
          {(["queued", "processing", "completed", "failed", "cancelled"] as const).map((s) => (
            <button
              key={s}
              type="button"
              className="text-left"
              onClick={() => setStatusAt(status === s ? "" : s === "cancelled" ? "cancelled,cancel_requested" : s)}
            >
              <div className="muted text-xs capitalize">{s}</div>
              <div className="text-xl font-semibold">{counts[s] ?? 0}</div>
            </button>
          ))}
        </div>
        <ProgressBar value={total ? done / total : 0} label={t("generation.jobsFinished")} />
        <div className="muted mt-1 text-xs">
          {counts.completed ?? 0} / {total} {t("generation.completed")} {counts.processing ?? 0}{" "}
          {t("generation.generating2")} {counts.queued ?? 0} {t("status.queued")}
          {(counts.awaiting_input ?? 0) > 0 && (
            <button type="button" className="ml-1 underline" onClick={() => setStatusAt("awaiting_input")}>
              · {counts.awaiting_input} {t("generation.waitingForYourAnswer2")}
            </button>
          )}
        </div>
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        <select
          className="input w-auto"
          value={status}
          onChange={(e) => setStatusAt(e.target.value)}
          aria-label={t("generation.filterByStatus")}
        >
          <option value="">{t("generation.allStatuses")}</option>
          {JOB_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, " ")}
            </option>
          ))}
        </select>
        <select
          className="input w-auto"
          value={kind}
          onChange={(e) => setKindAt(e.target.value)}
          aria-label={t("generation.filterByKind")}
        >
          <option value="">{t("bible.allKinds")}</option>
          {Object.entries(KIND_LABELS).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        {pager("ml-auto")}
      </div>

      {q.error && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {q.isLoading ? (
        <Spinner />
      ) : !jobs.length ? (
        <EmptyState icon={<Cpu className="size-8" />} title={t("generation.noGenerationJobs")}>
          {t("generation.jobsAppearHereWhenYouAnalyzeStoriesGenerateRefer")}{" "}
        </EmptyState>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="muted text-left text-xs">
              <tr className="border-b border-[var(--border)]">
                <th className="p-2">{t("generation.output")}</th>
                <th className="p-2">{t("project.kind")}</th>
                <th className="p-2">{t("series.status")}</th>
                <th className="p-2">{t("generation.attempts")}</th>
                <th className="p-2">{t("project.cost")}</th>
                <th className="p-2">{t("generation.latency")}</th>
                <th className="p-2">{t("world.created")}</th>
                <th className="p-2 text-right">{t("generation.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id} className="border-b border-[var(--border)] align-top last:border-0">
                  <td className="p-2">
                    {j.outputAssetId ? (
                      <AssetImage
                        assetId={j.outputAssetId}
                        alt={`${kindLabel(j.kind)} output`}
                        className="size-12 rounded"
                      />
                    ) : j.outputDeleted ? (
                      <div className="muted flex size-12 items-center justify-center rounded bg-[var(--panel-2)] text-[10px]">
                        {t("generation.deleted")}{" "}
                      </div>
                    ) : (
                      <div className="size-12 rounded bg-[var(--panel-2)]" />
                    )}
                  </td>
                  <td className="p-2">
                    <Link
                      to="/projects/$projectId/generation/$jobId"
                      params={{ projectId, jobId: j.id }}
                      className="font-medium hover:underline"
                    >
                      {kindLabel(j.kind)}
                    </Link>
                    <div className="muted text-xs">
                      {j.targetType ?? "—"} {j.targetId ? `· ${j.targetId.slice(0, 8)}` : ""} ·{" "}
                      {j.model ?? j.provider ?? ""}
                    </div>
                    {j.failureReason && <div className="mt-1 max-w-md text-xs text-red-500">{j.failureReason}</div>}
                  </td>
                  <td className="p-2">
                    <StatusChip status={j.status} />
                  </td>
                  <td className="p-2">
                    {j.attempts}/{j.maxAttempts}
                  </td>
                  <td className="p-2">{fmt.usd(j.costUsd)}</td>
                  <td className="p-2">{j.latencyMs ? fmt.ms(j.latencyMs) : "—"}</td>
                  <td className="muted p-2 text-xs" title={fmt.date(j.createdAt)}>
                    {fmt.ago(j.createdAt)}
                  </td>
                  <td className="p-2 text-right">
                    <div className="flex justify-end gap-1">
                      {(j.status === "queued" || j.status === "processing") && (
                        <button
                          type="button"
                          className="btn-ghost"
                          disabled={cancel.isPending}
                          onClick={() => cancel.mutate(j.id)}
                          aria-label={t("generation.cancelJob")}
                        >
                          <XCircle className="size-4" /> {t("common.cancel")}{" "}
                        </button>
                      )}
                      {(j.status === "failed" || j.status === "cancelled") && (
                        <button
                          type="button"
                          className="btn-ghost"
                          disabled={retry.isPending}
                          onClick={() => retry.mutate(j.id)}
                          aria-label={t("generation.retryJob")}
                        >
                          <RotateCcw className="size-4" /> {t("common.retry")}{" "}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pager("mt-3")}
    </div>
  );
}
