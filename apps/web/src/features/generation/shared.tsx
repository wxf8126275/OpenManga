import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "../../components/ui.tsx";
import { t } from "../../i18n/index.tsx";

export const KIND_LABELS: Record<string, string> = {
  story_analysis: t("jobKind.story_analysis"),
  story_rewrite: t("jobKind.story_rewrite"),
  chapter_plan: t("jobKind.chapter_plan"),
  page_prompts: t("jobKind.page_prompts"),
  narration_text: t("jobKind.narration_text"),
  narration_lint: t("jobKind.narration_lint"),
  narration_fix: t("jobKind.narration_fix"),
  audio_check: t("jobKind.audio_check"),
  narration_import: t("jobKind.narration_import"),
  story_coverage: t("jobKind.story_coverage"),
  narration_retime: t("jobKind.narration_retime"),
  social_copy: t("jobKind.social_copy"),
  character_reference: t("jobKind.character_reference"),
  location_reference: t("jobKind.location_reference"),
  prop_reference: t("jobKind.prop_reference"),
  style_reference: t("jobKind.style_reference"),
  panel_generation: t("jobKind.panel_generation"),
  panel_edit: t("jobKind.panel_edit"),
  cover: t("jobKind.cover"),
  coverage_sheet: t("jobKind.coverage_sheet"),
  duplicate_scan: t("jobKind.duplicate_scan"),
  thumbnail: t("jobKind.thumbnail"),
  youtube_package: t("jobKind.youtube_package"),
  expert_extract: t("jobKind.expert_extract"),
  bible_extract: t("jobKind.bible_extract"),
  timeline_extract: t("jobKind.timeline_extract"),
  lettering_translate: t("jobKind.lettering_translate"),
  video_edit: t("jobKind.video_edit"),
  continuity_check: t("jobKind.continuity_check"),
};

export const JOB_STATUSES = [
  "queued",
  "awaiting_input",
  "processing",
  "completed",
  "failed",
  "cancel_requested",
  "cancelled",
] as const;

export const kindLabel = (k: string) => KIND_LABELS[k] ?? k.replace(/_/g, " ");

export function CopyButton({ text, label = t("common.copy") }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn-secondary"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch (e) {
          toast.error(e);
        }
      }}
    >
      {done ? <Check className="size-4" /> : <Copy className="size-4" />} {done ? t("generation.copied") : label}
    </button>
  );
}

export function JsonBlock({ value, maxHeight = "20rem" }: { value: unknown; maxHeight?: string }) {
  return (
    <pre
      className="overflow-auto rounded-lg bg-[var(--panel-2)] p-3 font-mono text-xs leading-relaxed"
      style={{ maxHeight }}
    >
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? t("common.progress")}
      className="h-2 w-full overflow-hidden rounded-full bg-[var(--panel-2)]"
    >
      <div className="h-full bg-accent-500 transition-all" style={{ width: `${pct}%` }} />
    </div>
  );
}
