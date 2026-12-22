import { CameraAngle, type EdgeStyle, PanelSpec, ShotType, type StoredPanelSpec } from "@openmanga/schemas";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Lock,
  Move,
  Spline,
  SplitSquareHorizontal,
  SplitSquareVertical,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { get, patch, post, put } from "../../../api/client.ts";
import { qk, useAction } from "../../../api/hooks.ts";
import type { EditorPanel, LocationCard, PageDocument, PropCard } from "../../../api/types.ts";
import { clsx, Field, StatusChip, TagInput } from "../../../components/ui.tsx";
import { t } from "../../../i18n/index.tsx";
import { CommentBadge, useCommentCounts } from "../../comments/comments.tsx";
import { useProject, useProjectId } from "../../project/ProjectLayout.tsx";
import { EdgePicker } from "../EdgePicker.tsx";
import { ClipPanel } from "./ClipPanel.tsx";
import { CompareModels } from "./CompareModels.tsx";
import { CoverageSheet } from "./CoverageSheet.tsx";
import { Directing } from "./Directing.tsx";
import { Effects } from "./Effects.tsx";
import { ImageTools } from "./ImageTools.tsx";
import { OutfitPicker, type PanelOutfits } from "./OutfitPicker.tsx";
import { LayoutGuide } from "./PanelGuide.tsx";
import { AltText, type Qa, QaBadge, ReviewBadge } from "./PanelReview.tsx";
import { useEditor } from "./store.ts";
import { VideoShot } from "./VideoShot.tsx";

/** Prepared prompt fields the planner prefers over the panel spec, in the order the prompt reads them. */
const DRAFT_FIELDS = ["intent", "action", "expression", "composition", "lighting", "continuity"] as const;

type PanelDetail = {
  characters: { id: string; versionNumber: number; status: string; characterId: string; name: string }[];
};

/** `onDelete` is left out for members who may not delete panels (only the owner can). */
export function PanelList({ data, onDelete }: { data: PageDocument; onDelete?: (id: string) => void }) {
  const doc = useEditor((s) => s.doc);
  const selection = useEditor((s) => s.selection);
  const select = useEditor((s) => s.select);
  const ordered = [...doc.panels].sort((a, b) => a.order - b.order);
  const counts = useCommentCounts(useProjectId()).data;
  const reorder = useAction((panelIds: string[]) => post(`/pages/${data.page.id}/reorder-panels`, { panelIds }), {
    invalidate: [qk.page(data.page.id)],
  });
  const move = (idx: number, dir: -1 | 1) => {
    const ids = ordered.map((p) => p.id);
    const [id] = ids.splice(idx, 1);
    ids.splice(idx + dir, 0, id!);
    useEditor
      .getState()
      .commit((d) => ({ ...d, panels: d.panels.map((p) => ({ ...p, order: ids.indexOf(p.id) + 1 })) }));
    reorder.mutate(ids);
  };
  return (
    <ul className="space-y-1" aria-label={t("pages.panelsInReadingOrder")}>
      {ordered.map((p, i) => {
        const server = data.panels.find((s) => s.id === p.id);
        const active = selection?.type === "panel" && selection.ids.includes(p.id);
        return (
          <li
            key={p.id}
            className={clsx(
              "flex items-center gap-1 rounded-lg border px-2 py-1 text-xs",
              active ? "border-accent-500 bg-accent-600/10" : "border-[var(--border)]",
            )}
          >
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
              onClick={(e) => select({ type: "panel", ids: [p.id] }, e.shiftKey)}
            >
              <span className="font-semibold tabular-nums">{i + 1}</span>
              <span className="muted truncate">{server?.storyBeat || "Untitled panel"}</span>
            </button>
            <CommentBadge n={counts?.panels[p.id]} />
            {server && <StatusChip status={server.status} />}
            <button
              type="button"
              className="btn-ghost p-0.5"
              aria-label={t("pages.movePanelEarlier")}
              disabled={i === 0}
              onClick={() => move(i, -1)}
            >
              <ArrowUp className="size-3.5" />
            </button>
            <button
              type="button"
              className="btn-ghost p-0.5"
              aria-label={t("pages.movePanelLater")}
              disabled={i === ordered.length - 1}
              onClick={() => move(i, 1)}
            >
              <ArrowDown className="size-3.5" />
            </button>
            {onDelete && (
              <button
                type="button"
                className="btn-ghost p-0.5 text-red-500"
                aria-label={t("pages.deletePanel2")}
                onClick={() => onDelete(p.id)}
              >
                <Trash2 className="size-3.5" />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const areas = ["upper-left", "upper-right", "top", "bottom", "lower-left", "lower-right", "left", "right"];

function AdjustImageButton({ panelId, disabled }: { panelId: string; disabled: boolean }) {
  const active = useEditor((s) => s.adjustImageFor === panelId);
  return (
    <button
      type="button"
      className={active ? "btn-primary flex-1 text-xs" : "btn-secondary flex-1 text-xs"}
      disabled={disabled}
      aria-pressed={active}
      onClick={() => useEditor.getState().setAdjustImage(active ? null : panelId)}
    >
      <Move className="size-3.5" /> {active ? t("pages.doneMovingImage") : t("pages.moveZoomImageOnPage")}
    </button>
  );
}

/**
 * While the image is being adjusted: a zoom slider (no wheel needed) and what dragging can do. At 100% the image
 * just covers the panel, so it moves only along the side where it overflows; zoom in to move it freely.
 */
function ImageZoom({ panelId }: { panelId: string }) {
  const active = useEditor((s) => s.adjustImageFor === panelId);
  const scale = useEditor((s) => s.doc.panels.find((p) => p.id === panelId)?.imageTransform.scale ?? 1);
  if (!active) return null;
  const setScale = (v: number) =>
    useEditor.getState().commit((d) => ({
      ...d,
      panels: d.panels.map((p) => (p.id === panelId ? { ...p, imageTransform: { ...p.imageTransform, scale: v } } : p)),
    }));
  return (
    <div className="w-full space-y-1">
      <label className="flex items-center gap-2 text-xs">
        <span className="label w-10">{t("pages.zoom")}</span>
        <input
          type="range"
          className="flex-1"
          aria-label={t("pages.imageZoom")}
          min={1}
          max={4}
          step={0.05}
          value={scale}
          onChange={(e) => setScale(Number(e.target.value))}
        />
        <span className="w-10 text-right tabular-nums">{Math.round(scale * 100)}%</span>
      </label>
      <p className="muted text-xs">{t("pages.dragTheImageOnThePageToMoveItAt100ItJustCoversTh")} </p>
    </div>
  );
}

/**
 * A panel's outline: a rectangle until its points are edited. Edit shape shows a handle on every point (drag it,
 * double-click to remove) and a "+" on every edge (click to add a point there), for slanted gutters, pointed tops and
 * panels that slide into each other.
 */
function PanelShape({ panelId, disabled }: { panelId: string; disabled: boolean }) {
  const active = useEditor((s) => s.shapeEditFor === panelId);
  const shaped = useEditor((s) => Boolean(s.doc.panels.find((p) => p.id === panelId)?.frame.points));
  const edge = useEditor((s) => s.doc.panels.find((p) => p.id === panelId)?.frame.edge);
  const setEdge = (e: EdgeStyle | undefined) =>
    useEditor.getState().commit((d) => ({
      ...d,
      panels: d.panels.map((p) => {
        if (p.id !== panelId) return p;
        const { edge: _e, ...frame } = p.frame;
        return { ...p, frame: e ? { ...frame, edge: e } : frame };
      }),
    }));
  return (
    <div className="space-y-2 rounded-lg border border-[var(--border)] p-2">
      <div className="label">{t("pages.panelShapeAndBorder")}</div>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          className={active ? "btn-primary flex-1 text-xs" : "btn-secondary flex-1 text-xs"}
          disabled={disabled}
          aria-pressed={active}
          onClick={() => useEditor.getState().setShapeEdit(active ? null : panelId)}
        >
          <Spline className="size-3.5" /> {active ? t("pages.doneEditingShape") : t("pages.editShape")}
        </button>
        {shaped && (
          <button
            type="button"
            className="btn-ghost text-xs"
            disabled={disabled}
            onClick={() =>
              useEditor.getState().commit((d) => ({
                ...d,
                panels: d.panels.map((p) => {
                  if (p.id !== panelId) return p;
                  const { points: _p, ...box } = p.frame;
                  return { ...p, frame: box };
                }),
              }))
            }
          >
            {t("pages.resetToRectangle")}{" "}
          </button>
        )}
      </div>
      <EdgePicker
        label={t("pages.panelBorder")}
        inheritLabel={t("pages.projectDefault")}
        value={edge}
        disabled={disabled}
        onChange={setEdge}
      />
      {active && <p className="muted text-xs">{t("pages.dragAPointToMoveItClickADashedCircleOnAnEdgeToAd")} </p>}
    </div>
  );
}

export function PanelTab({
  data,
  panel,
  onDelete,
}: {
  data: PageDocument;
  panel: EditorPanel;
  onDelete?: (id: string) => void;
}) {
  const projectId = useProjectId();
  const locked = panel.approvalStatus === "locked";
  const [spec, setSpec] = useState<StoredPanelSpec>(
    () => panel.spec ?? PanelSpec.parse({ beat: panel.storyBeat || t("pages.newPanel") }),
  );
  useEffect(
    () => setSpec(panel.spec ?? PanelSpec.parse({ beat: panel.storyBeat || t("pages.newPanel") })),
    [panel.id, panel.specVersion],
  );
  const detail = useQuery({ queryKey: qk.panel(panel.id), queryFn: () => get<PanelDetail>(`/panels/${panel.id}`) });
  const locations = useQuery({
    queryKey: qk.locations(projectId),
    queryFn: () => get<{ locations: LocationCard[] }>(`/projects/${projectId}/locations`),
    select: (r) => r.locations,
  });
  const props = useQuery({
    queryKey: qk.props(projectId),
    queryFn: () => get<{ props: PropCard[] }>(`/projects/${projectId}/props`),
    select: (r) => r.props,
  });
  const inv = [qk.page(data.page.id), qk.panel(panel.id)];
  const outfits = useQuery({
    queryKey: [...qk.panel(panel.id), "outfits"],
    queryFn: () => get<PanelOutfits>(`/panels/${panel.id}/outfits`),
  });

  const saveSpec = useAction(() => put(`/panels/${panel.id}/spec`, { spec }), {
    invalidate: inv,
    success: t("pages.panelSpecSaved"),
  });
  const patchPanel = useAction((body: Record<string, unknown>) => patch(`/panels/${panel.id}`, body), {
    invalidate: inv,
  });
  const duplicate = useAction(() => post(`/pages/${data.page.id}/panels`, { duplicateOf: panel.id }), {
    invalidate: [qk.page(data.page.id)],
    success: t("pages.panelDuplicated"),
  });
  const split = useAction((direction: "horizontal" | "vertical") => post(`/panels/${panel.id}/split`, { direction }), {
    invalidate: [qk.page(data.page.id)],
    success: t("pages.panelSplit"),
  });

  const attached = detail.data?.characters ?? [];
  const isStrip = useProject().data?.project.settings.format === "vertical";
  const seam = panel.seam ?? undefined;
  // Prepared text outranks the spec fields in the compiled prompt (intent over the beat, action, expression,
  // composition and lighting), so an edit here looks ignored until it is discarded. Continuity merges instead.
  const draft = (panel.promptDraft ?? null) as Record<string, unknown> | null;
  const draftFields = DRAFT_FIELDS.filter((k) => {
    const v = draft?.[k];
    return Array.isArray(v) ? v.length > 0 : String(v ?? "").trim().length > 0;
  });
  const draftHasContinuity = draftFields.includes("continuity");
  const toggleCharacter = (c: PageDocument["cast"][number]) => {
    const current = attached.find((a) => a.characterId === c.id);
    const ids = current
      ? panel.characterVersionIds.filter((v) => v !== current.id)
      : c.currentVersionId
        ? [...panel.characterVersionIds, c.currentVersionId]
        : panel.characterVersionIds;
    patchPanel.mutate({ characterVersionIds: ids });
    setSpec((s) => ({
      ...s,
      characters: current
        ? s.characters.filter((x) => x.characterId !== c.id)
        : [...s.characters, { characterId: c.id, expression: "", pose: "", action: "", outfit: "", position: "" }],
    }));
  };
  const setField = <K extends keyof PanelSpec>(k: K, v: PanelSpec[K]) => setSpec((s) => ({ ...s, [k]: v }));
  const transform =
    useEditor((s) => s.doc.panels.find((p) => p.id === panel.id)?.imageTransform) ?? panel.imageTransform;
  const setTransform = (k: "focalX" | "focalY" | "scale", v: number) =>
    useEditor.getState().commit((d) => ({
      ...d,
      panels: d.panels.map((p) => (p.id === panel.id ? { ...p, imageTransform: { ...p.imageTransform, [k]: v } } : p)),
    }));

  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-1">
        <StatusChip status={panel.status} />
        <StatusChip status={panel.approvalStatus} />
        <QaBadge panelId={panel.id} qa={panel.qa as Qa | null} hasArt={Boolean(panel.activeArtworkAssetId)} />
        {panel.review && <ReviewBadge panelId={panel.id} review={panel.review} invalidate={inv} />}
        <div className="ml-auto flex gap-1">
          <button
            type="button"
            className="btn-ghost p-1.5"
            title={t("pages.duplicateCtrlD")}
            aria-label={t("pages.duplicatePanel")}
            disabled={locked}
            onClick={() => duplicate.mutate()}
          >
            <Copy className="size-4" />
          </button>
          <button
            type="button"
            className="btn-ghost p-1.5"
            title={t("pages.splitHorizontally")}
            aria-label={t("pages.splitHorizontally")}
            disabled={locked}
            onClick={() => split.mutate("horizontal")}
          >
            <SplitSquareVertical className="size-4" />
          </button>
          <button
            type="button"
            className="btn-ghost p-1.5"
            title={t("pages.splitVertically")}
            aria-label={t("pages.splitVertically")}
            disabled={locked}
            onClick={() => split.mutate("vertical")}
          >
            <SplitSquareHorizontal className="size-4" />
          </button>
          {onDelete && (
            <button
              type="button"
              className="btn-ghost p-1.5 text-red-500"
              aria-label={t("pages.deletePanel2")}
              disabled={locked}
              onClick={() => onDelete(panel.id)}
            >
              <Trash2 className="size-4" />
            </button>
          )}
        </div>
      </div>

      {panel.sourceSpan && (
        <details className="rounded-lg border border-[var(--border)] p-2">
          <summary className="cursor-pointer text-xs font-medium">{t("pages.fromTheStory")}</summary>
          <p className="muted mt-1 max-h-40 overflow-auto whitespace-pre-wrap text-xs">{panel.sourceSpan.text}</p>
          <Link
            to="/projects/$projectId/chapters/$chapterId"
            params={{ projectId, chapterId: data.page.chapterId }}
            hash="source"
            className="text-xs underline"
          >
            {t("pages.seeItInTheChapter")}{" "}
          </Link>
        </details>
      )}

      <div className="flex gap-1">
        {panel.approvalStatus !== "approved" && !locked && (
          <button
            type="button"
            className="btn-secondary flex-1"
            onClick={() => patchPanel.mutate({ approvalStatus: "approved" })}
          >
            {t("cast.approve")}{" "}
          </button>
        )}
        {panel.approvalStatus === "approved" && (
          <button
            type="button"
            className="btn-secondary flex-1"
            onClick={() => patchPanel.mutate({ approvalStatus: "draft" })}
          >
            {t("cast.unapprove")}{" "}
          </button>
        )}
        {panel.approvalStatus === "approved" && (
          <button
            type="button"
            className="btn-secondary flex-1"
            onClick={() => patchPanel.mutate({ approvalStatus: "locked" })}
          >
            <Lock className="size-3.5" /> {t("cast.lock")}{" "}
          </button>
        )}
        {locked && <p className="muted text-xs">{t("pages.lockedPanelsAreReadOnly")}</p>}
      </div>

      {draftFields.length > 0 && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
          <div className="font-medium">{t("pages.preparedPromptTextIsInUse")}</div>
          <p className="mt-1">
            {t("pages.preparePagePromptsWrote")} {draftFields.join(", ")}{" "}
            {t("pages.forThisPanelAndTheCompiledPromptUsesThatTextInst")}
            {draftHasContinuity ? t("pages.continuityIsAddedToYours") : ""}
            {t("pages.discardItToGoBackToWhatYouTypeHere")}
          </p>
          <button
            type="button"
            className="btn-ghost mt-1 text-xs"
            disabled={locked || patchPanel.isPending}
            onClick={() => patchPanel.mutate({ promptDraft: null })}
          >
            {t("pages.discardPreparedText")}{" "}
          </button>
        </div>
      )}

      <AltText panelId={panel.id} pageId={data.page.id} value={panel.altText ?? null} />

      <fieldset disabled={locked} className="space-y-3">
        <Field label={t("pages.storyBeat")}>
          <textarea className="input" rows={2} value={spec.beat} onChange={(e) => setField("beat", e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label={t("pages.shotType")}>
            <select
              className="input"
              value={spec.shotType}
              onChange={(e) => setField("shotType", e.target.value as PanelSpec["shotType"])}
            >
              {ShotType.options.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("pages.cameraAngle")}>
            <select
              className="input"
              value={spec.cameraAngle}
              onChange={(e) => setField("cameraAngle", e.target.value as PanelSpec["cameraAngle"])}
            >
              {CameraAngle.options.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div>
          <div className="label">{t("pages.charactersInPanel")}</div>
          <div className="flex flex-wrap gap-1">
            {data.cast.map((c) => {
              const a = attached.find((x) => x.characterId === c.id);
              const stale = a && c.currentVersionId && a.id !== c.currentVersionId;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={Boolean(a)}
                  onClick={() => toggleCharacter(c)}
                  className={clsx("chip border", a ? "border-accent-500 bg-accent-600/15" : "border-[var(--border)]")}
                  title={stale ? t("pages.anOlderAppearanceVersionIsAttached") : undefined}
                >
                  {c.name}
                  {a && (
                    <span className="muted">
                      v{a.versionNumber}
                      {stale ? t("pages.old") : ""}
                    </span>
                  )}
                </button>
              );
            })}
            {!data.cast.length && <span className="muted text-xs">{t("pages.noCharactersInThisProjectYet")}</span>}
          </div>
        </div>
        {spec.characters.map((pc, i) => {
          const name = data.cast.find((c) => c.id === pc.characterId)?.name ?? t("pages.characterFallback");
          // Planned specs name a character by its story key until it is edited here.
          const wearing = outfits.data?.characters.find(
            (c) => c.characterId === pc.characterId || c.analysisKey === pc.characterId,
          );
          const upd = (k: "expression" | "pose" | "action" | "outfit" | "position", v: string) =>
            setField(
              "characters",
              spec.characters.map((x, j) => (j === i ? { ...x, [k]: v } : x)),
            );
          return (
            <div key={pc.characterId} className="rounded-lg border border-[var(--border)] p-2">
              <div className="mb-1 text-xs font-medium">{name}</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(["expression", "pose", "action", "outfit", "position"] as const).map((k) => (
                  <input
                    key={k}
                    className="input text-xs"
                    placeholder={k === "outfit" ? t("pages.outfitDetail") : k}
                    aria-label={`${name} ${k}`}
                    value={pc[k]}
                    onChange={(e) => upd(k, e.target.value)}
                  />
                ))}
              </div>
              {wearing && (
                <OutfitPicker
                  projectId={projectId}
                  panelId={panel.id}
                  entry={wearing}
                  locked={locked}
                  invalidate={[qk.panel(panel.id), ["prompt-preview", panel.id]]}
                />
              )}
            </div>
          );
        })}

        <Field label={t("project.checkLocation")}>
          <select
            className="input"
            value={
              locations.data?.find(
                (l) =>
                  l.currentVersionId === panel.locationVersionId || l.currentVersion?.id === panel.locationVersionId,
              )?.id ?? ""
            }
            onChange={(e) => {
              const loc = locations.data?.find((l) => l.id === e.target.value);
              patchPanel.mutate({ locationVersionId: loc?.currentVersionId ?? null });
              setField("locationId", loc?.id);
            }}
          >
            <option value="">{t("series.none")}</option>
            {locations.data?.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>

        {/*
          The API and the prompt have always taken props; only the editor never sent them, so a prop reached a
          panel exactly once — when AI planning put it there — and could never be added or removed by hand.
        */}
        {isStrip && (
          // Vertical strips only: the seam belongs to the panel that follows it, so a scene change is authored on
          // the panel that opens the new scene. The first panel of a strip ignores its own seam.
          <Field
            label={t("pages.seamAboveThisPanel")}
            hint={t("pages.howThisPanelMeetsTheOneBeforeItInTheScrollingStr")}
          >
            <div className="grid grid-cols-2 gap-1.5">
              <select
                className="input text-xs"
                aria-label={t("pages.seamKind")}
                value={seam?.kind ?? "gap"}
                onChange={(e) => {
                  const kind = e.target.value as NonNullable<EditorPanel["seam"]>["kind"];
                  patchPanel.mutate({ seam: kind === "gap" && !seam?.size ? null : { ...seam, kind } });
                }}
              >
                <option value="gap">{t("pages.gapSeparateBeats")}</option>
                <option value="butt">{t("pages.noGapContinuousAction")}</option>
                <option value="bleed">{t("pages.overlapHardEdge")}</option>
                <option value="dissolve">{t("pages.overlapBlended")}</option>
                <option value="fade">{t("pages.fadeThroughAColour")}</option>
              </select>
              <input
                className="input text-xs"
                type="number"
                min={0}
                max={2000}
                step={10}
                aria-label={t("pages.seamSizeInPixels")}
                placeholder={t("pages.sizePxPlaceholder")}
                value={seam?.size ?? ""}
                onChange={(e) => {
                  const size = e.target.value === "" ? undefined : Math.max(0, Number(e.target.value));
                  patchPanel.mutate({ seam: { kind: seam?.kind ?? "gap", ...seam, size } });
                }}
              />
            </div>
            {seam?.kind === "fade" && (
              <input
                className="input mt-1.5 text-xs"
                aria-label={t("pages.fadeColour")}
                placeholder="#000000 (defaults to the strip background)"
                value={seam.color ?? ""}
                onChange={(e) => {
                  const color = e.target.value.trim();
                  patchPanel.mutate({ seam: { ...seam, color: /^#[0-9a-fA-F]{6}$/.test(color) ? color : undefined } });
                }}
              />
            )}
          </Field>
        )}

        <Field label={t("project.checkProps")} hint={t("pages.attachedPropsAreDescribedInThePromptAndTheirRefe")}>
          <div className="flex flex-wrap gap-1">
            {props.data?.map((p) => {
              const attached = p.currentVersionId ? panel.propVersionIds.includes(p.currentVersionId) : false;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={!p.currentVersionId}
                  aria-pressed={attached}
                  onClick={() =>
                    patchPanel.mutate({
                      propVersionIds: attached
                        ? panel.propVersionIds.filter((v) => v !== p.currentVersionId)
                        : [...panel.propVersionIds, p.currentVersionId!],
                    })
                  }
                  className={clsx(
                    "chip border",
                    attached ? "border-accent-500 bg-accent-600/15" : "border-[var(--border)]",
                  )}
                >
                  {p.name}
                </button>
              );
            })}
            {!props.data?.length && <span className="muted text-xs">{t("pages.noPropsInThisProjectYet")}</span>}
          </div>
        </Field>

        {(["composition", "foreground", "midground", "background", "lighting", "emotion", "action"] as const).map(
          (k) => (
            <Field key={k} label={k[0]!.toUpperCase() + k.slice(1)}>
              <input className="input" value={spec[k] ?? ""} onChange={(e) => setField(k, e.target.value)} />
            </Field>
          ),
        )}
        <Field label={t("pages.continuityRequirements")}>
          <TagInput
            value={spec.continuityRequirements}
            onChange={(v) => setField("continuityRequirements", v)}
            placeholder={t("pages.continuityPlaceholderPanel")}
          />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label={t("pages.negativeSpace")}>
            <select
              className="input"
              value={spec.negativeSpace?.area ?? ""}
              onChange={(e) =>
                setField(
                  "negativeSpace",
                  e.target.value
                    ? { area: e.target.value, purpose: spec.negativeSpace?.purpose ?? "dialogue" }
                    : undefined,
                )
              }
            >
              <option value="">{t("series.none")}</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("pages.for")}>
            <select
              className="input"
              disabled={!spec.negativeSpace}
              value={spec.negativeSpace?.purpose ?? "dialogue"}
              onChange={(e) =>
                spec.negativeSpace &&
                setField("negativeSpace", { ...spec.negativeSpace, purpose: e.target.value as "dialogue" })
              }
            >
              <option value="dialogue">{t("pages.dialogue")}</option>
              <option value="narration">{t("pages.narration")}</option>
              <option value="sfx">{t("pages.sfx")}</option>
            </select>
          </Field>
        </div>
        <Directing
          value={spec.direction}
          figures={data.cast
            .filter((c) => attached.some((a) => a.characterId === c.id))
            .map((c) => ({ id: c.id, name: c.name }))}
          onChange={(direction) => setSpec((s) => ({ ...s, direction }))}
        />
        <button
          type="button"
          className="btn-primary w-full"
          disabled={saveSpec.isPending}
          onClick={() => saveSpec.mutate()}
        >
          {t("pages.savePanelSpec")}{" "}
        </button>
      </fieldset>

      <Effects key={panel.id} panelId={panel.id} value={panel.effects} locked={locked} invalidate={inv} />

      <ImageTools
        panelId={panel.id}
        cast={data.cast.filter((c) => attached.some((a) => a.characterId === c.id)).map((c) => c.name)}
        hasArt={Boolean(panel.activeArtworkAssetId)}
        locked={locked}
        invalidate={inv}
      />

      <CompareModels panelId={panel.id} locked={locked} invalidate={inv} />

      <CoverageSheet panelId={panel.id} pageId={data.page.id} locked={locked} />

      <LayoutGuide
        panel={panel}
        locked={locked}
        aspect={(panel.frame.width * data.page.width) / (panel.frame.height * data.page.height)}
        invalidate={[...inv, ["prompt-preview", panel.id]]}
      />

      <PanelShape panelId={panel.id} disabled={locked} />

      <VideoShot panel={panel} locked={locked} onPatch={(video) => patchPanel.mutate({ video })} />

      <ClipPanel panelId={panel.id} video={panel.video ?? null} locked={locked} invalidate={inv} />

      {panel.artwork && (
        <div className="space-y-2 rounded-lg border border-[var(--border)] p-2">
          <div className="label">{t("pages.artworkCropOriginalIsNeverModified")}</div>
          <div className="flex flex-wrap gap-1">
            <AdjustImageButton panelId={panel.id} disabled={locked} />
            <button
              type="button"
              className="btn-ghost text-xs"
              disabled={locked}
              onClick={() =>
                useEditor.getState().commit((d) => ({
                  ...d,
                  panels: d.panels.map((p) =>
                    p.id === panel.id ? { ...p, imageTransform: { focalX: 0.5, focalY: 0.5, scale: 1 } } : p,
                  ),
                }))
              }
            >
              {t("pages.reset")}{" "}
            </button>
          </div>
          <ImageZoom panelId={panel.id} />
          <p className="muted text-xs">{t("pages.orDoubleClickThePanelOnThePageDragToMoveTheImage")} </p>
          {(
            [
              ["focalX", t("pages.focalX"), 0, 1, 0.01],
              ["focalY", t("pages.focalY"), 0, 1, 0.01],
              ["scale", t("pages.zoom"), 1, 8, 0.05],
            ] as const
          ).map(([k, label, min, max, step]) => (
            <label key={k} className="flex items-center gap-2 text-xs">
              <span className="w-14">{label}</span>
              <input
                type="range"
                className="flex-1"
                min={min}
                max={max}
                step={step}
                value={transform[k]}
                disabled={locked}
                onChange={(e) => setTransform(k, Number(e.target.value))}
              />
              <span className="w-10 text-right tabular-nums">{transform[k].toFixed(2)}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
