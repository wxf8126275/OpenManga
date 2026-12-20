import { useQuery, useQueryClient } from "@tanstack/react-query";
import { History } from "lucide-react";
import { useState } from "react";
import { del, get, post } from "../../api/client.ts";
import { qk, useAction } from "../../api/hooks.ts";
import { ConfirmDialog, EmptyState, ErrorBox, Modal, Spinner } from "../../components/ui.tsx";
import { formatDateTime } from "../../i18n/format.ts";
import { currentLang, t } from "../../i18n/index.tsx";
import { useProject } from "./ProjectLayout.tsx";

type Group = {
  id: string;
  label: string;
  reason: string;
  createdAt: string;
  chapters: { chapterId: string; title: string; pageCount: number; panelCount: number }[];
};

export function SnapshotsButton({ projectId, chapterId }: { projectId: string; chapterId?: string }) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [restoring, setRestoring] = useState<Group | null>(null);
  const [deleting, setDeleting] = useState<Group | null>(null);
  const qc = useQueryClient();
  const role = useProject().data?.role;
  const canEdit = role === "owner" || role === "editor" || role === "admin";
  const canManage = role === "owner" || role === "admin";
  const key = ["snapshots", projectId];
  const history = useQuery({
    queryKey: key,
    queryFn: () => get<{ groups: Group[] }>(`/projects/${projectId}/snapshots`),
    enabled: open,
  });
  const save = useAction(
    () =>
      post(chapterId ? `/chapters/${chapterId}/snapshots` : `/projects/${projectId}/snapshots`, {
        label: label.trim() || t("project.defaultSnapshotLabel"),
      }),
    { invalidate: [key], success: t("project.snapshotSaved"), onSuccess: () => setLabel("") },
  );
  const restore = useAction(
    (id: string) => post<{ restored: { chapterId: string }[] }>(`/projects/${projectId}/snapshots/${id}/restore`),
    {
      invalidate: [
        key,
        qk.project(projectId),
        qk.chapters(projectId),
        qk.generations(projectId),
        ["page"],
        ["chapter"],
        ["narration"],
      ],
      success: "Production restored; the previous state was saved as a snapshot",
      onSuccess: () => {
        setRestoring(null);
        qc.invalidateQueries({ queryKey: ["video-preview"] });
      },
    },
  );
  const remove = useAction((id: string) => del(`/projects/${projectId}/snapshots/${id}`), {
    invalidate: [key],
    success: t("project.snapshotDeleted"),
    onSuccess: () => setDeleting(null),
  });
  const groups =
    history.data?.groups.filter((g) => !chapterId || g.chapters.some((c) => c.chapterId === chapterId)) ?? [];
  return (
    <>
      <button type="button" className="btn-secondary" onClick={() => setOpen(true)}>
        <History className="size-4" /> {t("project.snapshots")}{" "}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("project.productionSnapshots")} wide>
        <p className="mb-4 text-sm text-muted">{t("project.rePlanningAndBulkGenerationSaveTheCurrentProduct")} </p>
        {canEdit && (
          <div className="mb-4 flex gap-2">
            <input
              className="input flex-1"
              aria-label={t("project.snapshotName")}
              placeholder={t("project.snapshotName")}
              value={label}
              maxLength={160}
              onChange={(e) => setLabel(e.target.value)}
            />
            <button type="button" className="btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>
              {save.isPending ? t("common.saving") : chapterId ? "Save chapter" : "Save project"}
            </button>
          </div>
        )}
        {save.error && <ErrorBox error={save.error} />}
        {history.isLoading && <Spinner />}
        {history.error && <ErrorBox error={history.error} />}
        {!history.isLoading && !groups.length && (
          <EmptyState title={t("project.noSnapshotsYet")}>
            {t("project.saveYourCurrentProductionBeforeMakingChanges")}
          </EmptyState>
        )}
        <div className="space-y-2">
          {groups.map((group) => (
            <div key={group.id} className="card flex items-center justify-between gap-4 p-3">
              <div>
                <p className="font-medium">{group.label}</p>
                <p className="text-xs text-muted">
                  {formatDateTime(group.createdAt, currentLang())} ·{" "}
                  {t("project.chapterCount", { count: group.chapters.length })} ·{" "}
                  {t("project.pageCount", { count: group.chapters.reduce((n, c) => n + c.pageCount, 0) })} ·{" "}
                  {t("project.panelCount", { count: group.chapters.reduce((n, c) => n + c.panelCount, 0) })}
                </p>
                <p className="text-xs text-muted">{group.chapters.map((c) => c.title).join(", ")}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button type="button" className="btn-secondary" disabled={!canEdit} onClick={() => setRestoring(group)}>
                  {t("dashboard.restore")}{" "}
                </button>
                {canManage && (
                  <button type="button" className="btn-ghost" onClick={() => setDeleting(group)}>
                    {t("series.delete")}{" "}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Modal>
      <ConfirmDialog
        open={Boolean(restoring)}
        title={t("project.restoreProductionSnapshot")}
        confirmLabel={t("dashboard.restore")}
        busy={restore.isPending}
        onClose={() => setRestoring(null)}
        onConfirm={() => restoring && restore.mutate(restoring.id)}
      >
        {t("project.thisRestoresAll")} {restoring?.chapters.length} chapters in “{restoring?.label}”, including artwork,
        lettering, narration and comments. Your current production is saved first so this can be undone. Approved or
        locked content stays protected.
        {restore.error && <ErrorBox error={restore.error} />}
      </ConfirmDialog>
      <ConfirmDialog
        open={Boolean(deleting)}
        title={t("project.deleteSnapshot")}
        danger
        confirmLabel={t("project.deleteSnapshot2")}
        busy={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      >
        “{deleting?.label}” will no longer be restorable. Its unused artwork and audio become eligible for your storage
        cleanup policy.
        {remove.error && <ErrorBox error={remove.error} />}
      </ConfirmDialog>
    </>
  );
}
