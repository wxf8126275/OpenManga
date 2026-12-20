import type { CustomLayout } from "@openmanga/schemas";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Download, Lock, X } from "lucide-react";
import { useEffect, useState } from "react";
import { del, get, patch, post } from "../../../api/client.ts";
import { qk, useAction, useMeta } from "../../../api/hooks.ts";
import type { PageDocument } from "../../../api/types.ts";
import { ConfirmDialog, clsx, Field, StatusChip } from "../../../components/ui.tsx";
import { t as tr } from "../../../i18n/index.tsx";
import { ActiveBatches } from "../../generation/BatchStatus.tsx";
import { useProject, useProjectId } from "../../project/ProjectLayout.tsx";
import { PreviewVideoButton } from "../../video/VideoPreview.tsx";
import { BulkGenerateButton, LayoutThumb } from "../BulkGenerate.tsx";
import { EdgePicker } from "../EdgePicker.tsx";
import { useEditor } from "./store.ts";

export function PageTab({ data }: { data: PageDocument }) {
  const projectId = useProjectId();
  const { data: meta } = useMeta();
  const film = useProject().data?.project.settings.format === "film";
  const p = data.page;
  const [form, setForm] = useState({
    purpose: p.purpose,
    pacing: p.pacing,
    visualEmphasis: p.visualEmphasis,
    pageTurnHook: p.pageTurnHook,
  });
  const [swap, setSwap] = useState<string | null>(null);
  // The panels' border when they all share one (or all follow the project's): shown as the page-wide choice.
  const panelEdge = useEditor((s) => {
    const edges = s.doc.panels.map((pn) => pn.frame.edge);
    const first = edges[0];
    return first && edges.every((e) => e?.style === first.style && e.size === first.size) ? first : undefined;
  });
  const [layoutName, setLayoutName] = useState("");
  const qc = useQueryClient();
  const library = useQuery({ queryKey: ["layouts"], queryFn: () => get<{ layouts: CustomLayout[] }>("/layouts") });
  const projectLayouts = useProject().data?.project.settings.layouts ?? [];
  // The project's copies first, then the rest of the user's library.
  const saved = [
    ...projectLayouts,
    ...(library.data?.layouts ?? []).filter((l) => !projectLayouts.some((x) => x.id === l.id)),
  ];
  const saveLayout = useAction((name: string) => post("/layouts", { name, pageId: p.id }), {
    success: tr("pages.savedToLayouts"),
    onSuccess: () => {
      setLayoutName("");
      void qc.invalidateQueries({ queryKey: ["layouts"] });
    },
  });
  const [removing, setRemoving] = useState<CustomLayout | null>(null);
  // Gone from the library and from this project; pages already laid out with it keep their panels.
  const removeLayout = useAction(
    async (l: CustomLayout) => {
      if (library.data?.layouts.some((x) => x.id === l.id)) await del(`/layouts/${l.id}`);
      if (projectLayouts.some((x) => x.id === l.id))
        await patch(`/projects/${projectId}`, {
          settings: { layouts: projectLayouts.filter((x) => x.id !== l.id) },
        });
    },
    {
      success: tr("pages.layoutDeleted"),
      onSuccess: () => {
        setRemoving(null);
        void qc.invalidateQueries({ queryKey: ["layouts"] });
        void qc.invalidateQueries({ queryKey: qk.project(projectId) });
      },
    },
  );
  useEffect(
    () =>
      setForm({ purpose: p.purpose, pacing: p.pacing, visualEmphasis: p.visualEmphasis, pageTurnHook: p.pageTurnHook }),
    [p.id, p.updatedAt],
  );
  const inv = [qk.page(p.id), qk.chapter(p.chapterId)];
  const save = useAction((body: Record<string, unknown>) => patch(`/pages/${p.id}`, body), {
    invalidate: inv,
    success: tr("pages.pageSaved"),
  });
  const layout = useAction((layoutTemplate: string) => post(`/pages/${p.id}/layout`, { layoutTemplate }), {
    invalidate: inv,
    success: tr("pages.layoutApplied"),
    onSuccess: () => setSwap(null),
  });
  const exportPng = useAction(() => post(`/projects/${projectId}/exports`, { kind: "png_pages", pageIds: [p.id] }), {
    invalidate: [qk.exports(projectId)],
    success: tr("pages.pngExportQueued"),
  });
  const idx = data.siblings.findIndex((s) => s.id === p.id);
  const prev = data.siblings[idx - 1];
  const next = data.siblings[idx + 1];
  const locked = p.status === "locked";

  return (
    <div className="space-y-4 text-sm">
      <div className="flex items-center justify-between">
        {prev ? (
          <Link
            to="/projects/$projectId/pages/$pageId"
            params={{ projectId, pageId: prev.id }}
            search={{}}
            className="btn-ghost"
          >
            <ChevronLeft className="size-4" /> {tr("reader.page")} {prev.order}
          </Link>
        ) : (
          <span />
        )}
        <span className="muted text-xs">
          {tr("reader.page")} {p.order} of {data.siblings.length}
        </span>
        {next ? (
          <Link
            to="/projects/$projectId/pages/$pageId"
            params={{ projectId, pageId: next.id }}
            search={{}}
            className="btn-ghost"
          >
            {tr("reader.page")} {next.order} <ChevronRight className="size-4" />
          </Link>
        ) : (
          <span />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <StatusChip status={p.status} />
        {p.status === "draft" && (
          <button type="button" className="btn-secondary py-1" onClick={() => save.mutate({ status: "approved" })}>
            {tr("pages.approvePage")}{" "}
          </button>
        )}
        {p.status === "approved" && (
          <>
            <button type="button" className="btn-secondary py-1" onClick={() => save.mutate({ status: "draft" })}>
              {tr("cast.unapprove")}{" "}
            </button>
            <button type="button" className="btn-secondary py-1" onClick={() => save.mutate({ status: "locked" })}>
              <Lock className="size-3.5" /> {tr("cast.lock")}{" "}
            </button>
          </>
        )}
      </div>
      <fieldset disabled={locked} className="space-y-3">
        {(["purpose", "pacing", "visualEmphasis", "pageTurnHook"] as const).map((k) => (
          <Field
            key={k}
            label={
              {
                purpose: tr("pages.pagePurposeField"),
                pacing: tr("story.pacing"),
                visualEmphasis: tr("pages.visualEmphasisField"),
                pageTurnHook: tr("pages.pageTurnHook"),
              }[k]
            }
          >
            <textarea
              className="input"
              rows={2}
              value={form[k]}
              onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))}
            />
          </Field>
        ))}
        <button
          type="button"
          className="btn-primary w-full"
          disabled={save.isPending}
          onClick={() => save.mutate(form)}
        >
          {tr("pages.savePagePlan")}{" "}
        </button>
        <div hidden={film} className="space-y-2 rounded-lg border border-[var(--border)] p-2">
          <div className="label">{tr("pages.borders")}</div>
          <EdgePicker
            label={tr("pages.thisPagesEdge")}
            inheritLabel={tr("pages.projectDefault")}
            value={p.edge ?? undefined}
            onChange={(edge) => save.mutate({ edge: edge ?? null })}
          />
          <EdgePicker
            label={tr("pages.everyPanelOnThisPage")}
            inheritLabel={tr("pages.projectDefault")}
            value={panelEdge}
            onChange={(edge) =>
              useEditor.getState().commit((d) => ({
                ...d,
                panels: d.panels.map((pn) => {
                  const { edge: _e, ...frame } = pn.frame;
                  return { ...pn, frame: edge ? { ...frame, edge } : frame };
                }),
              }))
            }
          />
          <p className="muted text-xs">{tr("pages.thePageEdgeOverridesTheProjectsForThisPageOnlyTh")} </p>
        </div>
        <div hidden={film}>
          <div className="label">
            {tr("pages.layoutTemplate")}{" "}
            {p.layoutTemplate
              ? `(current: ${p.layoutTemplate.startsWith("custom:") ? (saved.find((l) => `custom:${l.id}` === p.layoutTemplate)?.name ?? "a saved layout") : p.layoutTemplate})`
              : tr("pages.custom")}
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {meta?.layouts.map((t) => (
              <button
                key={t.key}
                type="button"
                title={t.name}
                aria-label={tr("pages.useLayoutAria", { name: t.name })}
                onClick={() => setSwap(t.key)}
                className={clsx(
                  "card flex flex-col items-center p-1.5 text-[10px] hover:border-accent-500",
                  p.layoutTemplate === t.key && "border-accent-500",
                )}
              >
                <LayoutThumb frames={t.frames} className="h-10 w-7" />
              </button>
            ))}
          </div>
          {saved.length > 0 && (
            <>
              <div className="label mt-2">{tr("pages.yourLayouts")}</div>
              <div className="grid grid-cols-4 gap-1.5">
                {saved.map((l) => (
                  <div key={l.id} className="relative">
                    <button
                      type="button"
                      title={`${l.name} · ${l.frames.length} panel${l.frames.length === 1 ? "" : "s"}`}
                      aria-label={tr("pages.useLayoutAria", { name: l.name })}
                      onClick={() => setSwap(`custom:${l.id}`)}
                      className={clsx(
                        "card flex flex-col items-center gap-0.5 p-1.5 text-[10px] hover:border-accent-500",
                        p.layoutTemplate === `custom:${l.id}` && "border-accent-500",
                      )}
                    >
                      <LayoutThumb frames={l.frames} className="h-10 w-7" />
                      <span className="w-full truncate text-center">{l.name}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={tr("pages.deleteLayoutAria", { name: l.name })}
                      title={tr("pages.deleteLayout")}
                      onClick={() => setRemoving(l)}
                      className="absolute -top-1.5 -right-1.5 rounded-full border border-[var(--border)] bg-[var(--panel)] p-0.5 hover:text-red-500"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
          <form
            className="mt-2 flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (layoutName.trim()) saveLayout.mutate(layoutName.trim());
            }}
          >
            <input
              className="input flex-1 text-xs"
              aria-label={tr("pages.layoutName")}
              placeholder={tr("pages.nameThisPagesLayout")}
              maxLength={80}
              value={layoutName}
              onChange={(e) => setLayoutName(e.target.value)}
            />
            <button
              type="submit"
              className="btn-secondary text-xs"
              disabled={saveLayout.isPending || !layoutName.trim()}
            >
              {tr("pages.saveAsLayout")}{" "}
            </button>
          </form>
          <p className="muted text-xs">{tr("pages.savesThisPagesPanelsShapesAndBordersIncludedToYo")} </p>
        </div>
      </fieldset>
      <div className="grid gap-2">
        <BulkGenerateButton
          projectId={projectId}
          scope={{ pageId: p.id }}
          label={film ? tr("pages.generateShot") : tr("pages.generatePage")}
        />
        <ActiveBatches projectId={projectId} pageId={p.id} compact />
        <PreviewVideoButton
          projectId={projectId}
          scope={{ pageId: p.id }}
          label={film ? tr("pages.previewShotVideo") : tr("pages.previewPageVideo")}
          title={tr("pages.previewPageTitle", { order: p.order })}
        />
        <button
          type="button"
          className="btn-secondary"
          disabled={exportPng.isPending}
          onClick={() => exportPng.mutate()}
        >
          <Download className="size-4" /> {tr("pages.exportPagePNG")}{" "}
        </button>
      </div>
      <ConfirmDialog
        open={Boolean(swap)}
        title={tr("pages.swapLayoutTemplate")}
        confirmLabel={tr("pages.applyLayout")}
        busy={layout.isPending}
        onClose={() => setSwap(null)}
        onConfirm={() => swap && layout.mutate(swap)}
      >
        {tr("pages.existingPanelsAreMovedIntoTheNewFramesInReadingO")}{" "}
      </ConfirmDialog>
      <ConfirmDialog
        open={Boolean(removing)}
        title={tr("pages.deleteLayoutTitle", { name: removing?.name ?? "" })}
        confirmLabel={tr("series.delete")}
        danger
        busy={removeLayout.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && removeLayout.mutate(removing)}
      >
        {tr("pages.itIsRemovedFromYourLayoutsAndFromThisProjectPage")}{" "}
      </ConfirmDialog>
    </div>
  );
}
