import { useQuery } from "@tanstack/react-query";
import { RefreshCw, ScanEye } from "lucide-react";
import { useState } from "react";
import { get, patch, post } from "../../../api/client.ts";
import { useAction } from "../../../api/hooks.ts";
import { t } from "../../../i18n/index.tsx";
import { useAiBody } from "../../ai/AiPicker.tsx";

/** Art that needs a human look, e.g. generated on the fallback provider after a content-policy block. */
export function ReviewBadge({
  panelId,
  review,
  invalidate,
}: {
  panelId: string;
  review: { message: string };
  invalidate: readonly (readonly unknown[])[];
}) {
  const dismiss = useAction(() => post(`/panels/${panelId}/review/dismiss`), {
    invalidate,
    success: t("pages.markedReviewed"),
  });
  return (
    <button
      type="button"
      className="chip bg-violet-500/15 text-violet-700 dark:text-violet-300"
      title={`${review.message} Click to mark as reviewed.`}
      disabled={dismiss.isPending}
      onClick={() => dismiss.mutate()}
    >
      {t("pages.needsReview2")}
    </button>
  );
}

export type Qa = {
  verdict: "ok" | "mismatch";
  problems: string[];
  notes?: string;
  stale?: boolean;
  model?: string;
  checkedAt?: string;
  /** What the project's visual checks did about a failure: a re-roll queued, or why not. */
  autoFix?: { jobId?: string; attempt?: number; skipped?: string };
};

/** Result of the automatic cast/headcount check, plus a manual "check now". */
export function QaBadge({ panelId, qa, hasArt }: { panelId: string; qa: Qa | null; hasArt: boolean }) {
  // Falls back to a text key of the caller's; the project's configured vision key still takes priority server-side.
  const aiText = useAiBody("text");
  const check = useAction(() => post(`/panels/${panelId}/check`, aiText()), {
    success: t("pages.consistencyCheckQueued"),
  });
  if (!hasArt) return null;
  // A mismatch names its first problem, so a stray sign in the art is not reported as a wrong cast.
  const label = !qa
    ? t("bible.notChecked")
    : qa.stale
      ? t("pages.checkOutdated")
      : qa.verdict === "ok"
        ? t("pages.checkOK")
        : `${qa.problems[0] ?? t("pages.mismatch")}${qa.problems.length > 1 ? ` +${qa.problems.length - 1}` : ""}${qa.autoFix?.jobId ? t("pages.redrawing") : ""}`;
  const cls =
    qa?.verdict === "mismatch" && !qa.stale
      ? "chip bg-amber-500/15 text-amber-700 dark:text-amber-300"
      : qa?.verdict === "ok" && !qa.stale
        ? "chip bg-emerald-500/15 text-emerald-600"
        : "chip";
  const title = qa
    ? `${qa.problems.length ? qa.problems.join("; ") : t("pages.expectedCastMatch")}${qa.notes ? `. ${qa.notes}` : ""}${qa.model ? ` — ${qa.model}` : ""}${qa.autoFix?.jobId ? `. ${t("pages.redrawingAutomatically", { attempt: qa.autoFix.attempt ?? 0 })}` : qa.autoFix?.skipped ? `. ${t("pages.notRedrawn", { reason: qa.autoFix.skipped })}` : ""}`
    : t("pages.visionUncheckedHint");
  // Never checked: a real button, so it reads as something to do rather than a status.
  if (!qa)
    return (
      <button
        type="button"
        className="btn-secondary px-2 py-0.5 text-xs"
        disabled={check.isPending}
        title={title}
        onClick={() => check.mutate()}
      >
        <ScanEye className="size-3.5" /> {check.isPending ? t("pages.queuing") : t("pages.runCheck")}
      </button>
    );
  return (
    <span className="inline-flex items-center gap-1">
      <span className={cls} title={title}>
        {label}
      </span>
      <button
        type="button"
        className="btn-ghost p-1"
        disabled={check.isPending}
        title={t("pages.checkAgain")}
        aria-label={t("pages.checkAgain")}
        onClick={() => check.mutate()}
      >
        <RefreshCw className={check.isPending ? "size-3.5 animate-spin" : "size-3.5"} />
      </button>
    </span>
  );
}

/**
 * What the panel shows, for readers who cannot see it (EPUB, readers). Left empty, it is made from the story beat,
 * the dialogue and the sound effects; editable even on a locked panel.
 */
export function AltText({ panelId, pageId, value }: { panelId: string; pageId: string; value: string | null }) {
  const [text, setText] = useState(value ?? "");
  const suggested = useQuery({
    queryKey: ["alt-text", pageId],
    queryFn: () => get<{ panels: { panelId: string; suggested: string }[] }>(`/pages/${pageId}/alt-text`),
    select: (r) => r.panels.find((p) => p.panelId === panelId)?.suggested ?? "",
  });
  const save = useAction((altText: string | null) => patch(`/panels/${panelId}`, { altText }), {
    invalidate: [["alt-text", pageId]],
    success: t("pages.altTextSaved"),
  });
  const changed = text.trim() !== (value ?? "");
  return (
    <details className="text-sm">
      <summary className="cursor-pointer">
        {t("pages.altText")}
        {value ? "" : t("pages.madeFromTheBeatAndWords")}
      </summary>
      <div className="mt-1 space-y-1">
        <textarea
          className="input"
          rows={3}
          maxLength={2000}
          aria-label={t("pages.altText")}
          placeholder={suggested.data || t("pages.altTextPlaceholder")}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            className="btn-secondary py-1 text-xs"
            disabled={!changed || save.isPending}
            onClick={() => save.mutate(text.trim() || null)}
          >
            {t("pages.saveAltText")}{" "}
          </button>
          {suggested.data && !text && (
            <button type="button" className="btn-ghost py-1 text-xs" onClick={() => setText(suggested.data!)}>
              {t("pages.startFromTheSuggestion")}{" "}
            </button>
          )}
        </div>
      </div>
    </details>
  );
}
