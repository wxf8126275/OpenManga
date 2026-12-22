import { framePolygon } from "@openmanga/domain/browser";
import type { Frame } from "@openmanga/schemas";
import { Sparkles } from "lucide-react";
import { useState } from "react";
import { post } from "../../api/client.ts";
import { ConfirmDialog, fmt, Spinner, toast } from "../../components/ui.tsx";
import * as omI18n from "../../i18n/index.tsx";
import { t as tr } from "../../i18n/index.tsx";
import { AiChip, useAiBody } from "../ai/AiPicker.tsx";
import { useInvalidateBatches } from "../generation/BatchStatus.tsx";

type Scope = {
  pageId?: string;
  sceneId?: string;
  chapterId?: string;
  panelIds?: string[];
  /** Every location or every prop: one reference each. */
  references?: "character" | "location" | "prop";
  referenceKind?: string;
};

/** What the run makes, in the words the dialog uses. */
type Noun = { one: string; many: string; missing: string };
const PANELS: Noun = {
  one: tr("pages.nounPanel"),
  many: tr("pages.nounPanels"),
  missing: tr("pages.nounPanelsMissing"),
};
type Estimate = {
  confirmRequired?: boolean;
  count: number;
  skipped: number;
  total?: number;
  skippedReasons?: {
    inProgress: number;
    hasArtwork?: number;
    locked?: number;
    hasReference?: number;
    minor?: number;
  };
  estimatedUsd: number | null;
  budget?: {
    limitUsd: number | null;
    spentUsd: number;
    remainingUsd: number | null;
    exceeded: boolean;
    unpricedCalls: number;
  };
  provider?: { provider: string; model: string };
  /** Which mode this price was calculated for; the dialog will not show it against the other one. */
  batch?: boolean;
  preflight?: Preflight;
  credentials?: { text: boolean; image: boolean; mockMode: boolean };
  /** Reference runs: how many of the locations/props already have each kind of reference. */
  existing?: Record<string, number>;
};

type Preflight = {
  panels: number;
  harmVocabulary: { panels: number; terms: { term: string; panels: number }[] };
  characterWarnings: { characterId: string; name: string; versionNumber: number; panels: number; terms: string[] }[];
  distress: { panels: number };
  staleReferences: { name: string; versionNumber: number; panels: number }[];
  missingReferences: { name: string; versionNumber: number; panels: number }[];
};

/** What is likely to be blocked or lose identity, found before spending. Informational; nothing is prevented. */
export function PreflightNotes({ preflight: f }: { preflight: Preflight }) {
  const notes: string[] = [];
  for (const c of f.characterWarnings)
    notes.push(
      tr("pages.warnCharacter", {
        name: c.name,
        version: c.versionNumber,
        panels: tr("cast.panelCount", { count: c.panels }),
        terms: c.terms.map((x) => `“${x}”`).join(", "),
      }),
    );
  const panelTerms = f.harmVocabulary.terms.filter((t) => !f.characterWarnings.some((c) => c.terms.includes(t.term)));
  if (panelTerms.length)
    notes.push(tr("pages.warnPanelTerms", { list: panelTerms.map((x) => `“${x.term}” (${x.panels})`).join(", ") }));
  if (f.distress.panels)
    notes.push(tr("pages.warnDistress", { panels: tr("cast.panelCount", { count: f.distress.panels }) }));
  for (const r of f.staleReferences)
    notes.push(
      `${r.name} v${r.versionNumber}'s approved reference was made from an older description (${r.panels} panels)`,
    );
  for (const r of f.missingReferences)
    notes.push(
      `${r.name} v${r.versionNumber} has no approved reference, so identity isn't pinned (${r.panels} panels)`,
    );
  if (!notes.length) return null;
  return (
    <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
      <p className="mb-1 font-medium text-amber-700 dark:text-amber-300">{tr("pages.likelyToBeBlockedOrDrift")}</p>
      <ul className="list-disc space-y-0.5 pl-4">
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <p className="muted mt-1">{tr("pages.imageContentFiltersMetaMuseEspeciallyBlockTheseC")} </p>
    </div>
  );
}

function skippedText(e: Estimate) {
  const r = e.skippedReasons;
  if (!r) return e.skipped ? `${e.skipped} skipped` : "";
  return [
    r.inProgress && `${r.inProgress} already queued or generating`,
    r.hasArtwork && `${r.hasArtwork} already have artwork`,
    r.hasReference && `${r.hasReference} already have a reference`,
    r.minor && `${r.minor} minor or used once (main-only reference policy)`,
    r.locked && `${r.locked} locked`,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Bulk generation with count/cost confirmation. Progress is shown by the shared, server-backed batch status. */
export function BulkGenerateButton({
  projectId,
  scope,
  label,
  className,
  noun = PANELS,
  kinds,
}: {
  projectId: string;
  scope: Scope;
  label: string;
  className?: string;
  noun?: Noun;
  /** Reference runs: the kinds that can be drawn, first is the default. */
  kinds?: { value: string; label: string }[];
}) {
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [kind, setKind] = useState(kinds?.[0]?.value);
  const [onlyMissing, setOnlyMissing] = useState(true);
  const [batch, setBatch] = useState(false);
  const [busy, setBusy] = useState(false);
  const invalidateBatches = useInvalidateBatches(projectId);
  const aiImage = useAiBody("image");

  // Both toggles pass their new value in: state set in the same handler is not visible to this closure yet, so
  // reading `batch` here priced the run against the previous setting and left the estimate a click behind.
  const ask = async (missing = onlyMissing, asBatch = batch, refKind = kind) => {
    setBusy(true);
    try {
      setEstimate(
        await post<Estimate>(`/projects/${projectId}/generations/bulk`, {
          ...aiImage(),
          scope: refKind ? { ...scope, referenceKind: refKind } : scope,
          onlyMissing: missing,
          batch: asBatch,
        }),
      );
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  const confirm = async () => {
    setBusy(true);
    try {
      const r = await post<{ batchId: string | null; jobs: unknown[]; failures?: { error: string }[] }>(
        `/projects/${projectId}/generations/bulk`,
        { ...aiImage(), scope: kind ? { ...scope, referenceKind: kind } : scope, onlyMissing, confirm: true, batch },
      );
      setEstimate(null);
      if (!r.batchId) toast.info(tr("pages.nothingToGenerate"));
      else {
        await invalidateBatches();
        toast.success(
          batch
            ? tr("pages.batchSent", { count: r.jobs.length, noun: r.jobs.length === 1 ? noun.one : noun.many })
            : tr("pages.queuedCount", { count: r.jobs.length, noun: r.jobs.length === 1 ? noun.one : noun.many }),
        );
      }
      if (r.failures?.length)
        toast.error(
          tr("pages.queueFailures", { count: r.failures.length, noun: noun.many, error: r.failures[0]!.error }),
        );
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  const nothing = estimate !== null && estimate.count === 0;
  return (
    <>
      <AiChip cap="image" />
      <button type="button" className={className ?? "btn-primary"} disabled={busy} onClick={() => ask()}>
        {busy ? <Spinner /> : <Sparkles className="size-4" />} {label}
      </button>
      <ConfirmDialog
        open={Boolean(estimate)}
        title={label}
        confirmLabel={nothing ? tr("pages.nothingToQueue") : `Generate ${estimate?.count ?? 0}`}
        busy={busy}
        disabled={nothing}
        onClose={() => setEstimate(null)}
        onConfirm={confirm}
      >
        {estimate && (
          <div className="space-y-3">
            {kinds && (
              <div className="space-y-1 rounded-md bg-[var(--panel-2)] p-2 text-sm">
                <label className="flex items-center gap-2">
                  <span className="shrink-0">{tr("pages.draw")}</span>
                  <select
                    className="input"
                    value={kind}
                    disabled={busy}
                    onChange={(e) => {
                      setKind(e.target.value);
                      void ask(onlyMissing, batch, e.target.value);
                    }}
                  >
                    {kinds.map((k) => (
                      <option key={k.value} value={k.value}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                </label>
                {estimate.existing && (
                  <p className="muted text-xs">
                    {tr("pages.alreadyHave")}{" "}
                    {kinds
                      .map((k) => `${estimate.existing?.[k.value] ?? 0} with a ${k.label.toLowerCase()}`)
                      .join(", ")}
                    {estimate.total != null ? ` (of ${estimate.total})` : ""}.
                  </p>
                )}
              </div>
            )}
            {nothing ? (
              <p>
                <strong>{tr("pages.nothingToGenerate2")}</strong> {tr("comments.all")}{" "}
                {estimate.total ?? estimate.skipped} {noun.many} {omI18n.t("pages.areSkipped")}
                {skippedText(estimate) ? `: ${skippedText(estimate)}` : ""}.
                {estimate.skippedReasons?.inProgress
                  ? tr("pages.theirProgressIsShownInTheBatchStatusOnThisScreen")
                  : ""}
              </p>
            ) : (
              <>
                <p>
                  {tr("pages.thisWillQueue")} <strong>{estimate.count}</strong>{" "}
                  {omI18n.t("pages.individualImageGeneration")}
                  {estimate.count === 1 ? "" : "s"}
                  {skippedText(estimate) ? ` (skipped: ${skippedText(estimate)})` : ""}.
                </p>
                <p>
                  {tr("pages.estimatedCost")}{" "}
                  <strong>
                    {/* The response says which mode it priced, so a price is never shown against the other one. */}
                    {estimate.batch !== batch
                      ? tr("pages.repricing")
                      : estimate.estimatedUsd === null
                        ? tr("pages.unknownPrice")
                        : `≈ ${fmt.usd(estimate.estimatedUsd)}`}
                  </strong>
                  <span className="muted"> — {tr("pages.roughEstimate")}</span>
                </p>
                {estimate.credentials && !estimate.credentials.image && !estimate.credentials.mockMode && (
                  <p className="rounded-md bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300">
                    {tr("pages.youHaveNoImageCapableAPIKeySavedThisServerHasNoS")}{" "}
                  </p>
                )}
                <label className="flex items-start gap-2 rounded-md bg-[var(--panel-2)] p-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={batch}
                    disabled={busy}
                    onChange={(e) => {
                      setBatch(e.target.checked);
                      // Re-price immediately: the batch rate is half, and some providers cannot batch at all.
                      // The old estimate stays on screen while that runs — clearing it closed the whole dialog,
                      // and a re-price that fails (a provider with no batch API) left nothing but a toast.
                      void ask(onlyMissing, e.target.checked);
                    }}
                  />
                  <span>
                    <strong>{tr("pages.sendAsAProviderBatch")}</strong>{" "}
                    {omI18n.t("pages.halfPriceResultsWithin24hOftenSooner")}
                    <span className="muted">
                      {" "}
                      {noun.many[0]!.toUpperCase() + noun.many.slice(1)}{" "}
                      {omI18n.t("pages.waitAtTheProviderInsteadOfGeneratingNowOpenAIAnd")}
                    </span>
                  </span>
                </label>
                {estimate.preflight && <PreflightNotes preflight={estimate.preflight} />}
                {estimate.provider && (
                  <p className="muted text-xs">
                    {tr("pages.using")} {estimate.provider.provider} · {estimate.provider.model}
                  </p>
                )}
                {estimate.budget?.limitUsd != null && (
                  <p
                    className={
                      estimate.budget.spentUsd + (estimate.estimatedUsd ?? 0) >= estimate.budget.limitUsd
                        ? "rounded-md bg-amber-500/15 p-2 text-sm text-amber-700 dark:text-amber-300"
                        : "muted text-sm"
                    }
                  >
                    {tr("pages.projectBudget")} {fmt.usd(estimate.budget.spentUsd)} /{" "}
                    {fmt.usd(estimate.budget.limitUsd)} {omI18n.t("pages.spent")}
                    {estimate.budget.spentUsd + (estimate.estimatedUsd ?? 0) >= estimate.budget.limitUsd
                      ? omI18n.t("pages.thisBatchWouldGoOverYoullBeAskedToConfirm")
                      : ` — ${fmt.usd(estimate.budget.remainingUsd ?? 0)} left.`}
                  </p>
                )}
                {!!estimate.budget?.unpricedCalls && (
                  <p className="muted text-sm">
                    {estimate.budget.unpricedCalls} {omI18n.t("pages.earlierCall")}
                    {estimate.budget.unpricedCalls === 1 ? "" : "s"}{" "}
                    {omI18n.t("pages.couldNotBePricedNoRateSnapshotForThatModelSoSpen")}
                  </p>
                )}
              </>
            )}
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={onlyMissing}
                onChange={(e) => {
                  setOnlyMissing(e.target.checked);
                  void ask(e.target.checked);
                }}
              />
              {noun.missing}
            </label>
          </div>
        )}
      </ConfirmDialog>
    </>
  );
}

export function LayoutThumb({ frames, className }: { frames: Frame[]; className?: string }) {
  return (
    <svg viewBox="0 0 100 150" className={className ?? "h-12 w-8"} aria-hidden="true">
      <rect width="100" height="150" fill="currentColor" opacity="0.08" />
      {frames.map((f, i) =>
        f.points ? (
          // A shaped panel: its outline.
          <polygon
            key={i}
            points={framePolygon(f)
              .map((p) => `${(p.x * 100).toFixed(1)},${(p.y * 150).toFixed(1)}`)
              .join(" ")}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
          />
        ) : (
          <rect
            key={i}
            x={f.x * 100 + 2}
            y={f.y * 150 + 2}
            width={Math.max(1, f.width * 100 - 4)}
            height={Math.max(1, f.height * 150 - 4)}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
          />
        ),
      )}
    </svg>
  );
}
