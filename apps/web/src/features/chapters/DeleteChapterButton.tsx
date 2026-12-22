import { useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { del } from "../../api/client.ts";
import { qk, useAction } from "../../api/hooks.ts";
import { ConfirmDialog } from "../../components/ui.tsx";
import { t } from "../../i18n/index.tsx";

export function DeleteChapterButton({
  projectId,
  chapter,
  stats,
  onDeleted,
}: {
  projectId: string;
  chapter: { id: string; order: number; title: string };
  stats?: { pages: number; panels: number; narration?: number } | null;
  onDeleted?: () => void;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const remove = useAction(() => del(`/chapters/${chapter.id}`), {
    success: t("chapters.chapterDeleted", { title: chapter.title }),
    onSuccess: async () => {
      setOpen(false);
      qc.removeQueries({ queryKey: qk.chapter(chapter.id) });
      onDeleted?.();
      await qc.invalidateQueries({ queryKey: ["project", projectId] });
    },
  });
  return (
    <>
      <button
        type="button"
        className="btn-ghost text-red-500"
        onClick={() => setOpen(true)}
        aria-label={t("chapters.deleteChapterAria", { order: chapter.order })}
        title={t("chapters.deleteChapter")}
      >
        <Trash2 className="size-4" />
      </button>
      <ConfirmDialog
        open={open}
        danger
        busy={remove.isPending}
        title={t("chapters.deleteChapterTitle", { order: chapter.order, title: chapter.title })}
        confirmLabel={t("chapters.deleteChapter")}
        onClose={() => setOpen(false)}
        onConfirm={() => remove.mutate()}
      >
        <p>
          {t("chapters.thisPermanentlyRemovesTheChapterWithItsScenesPag")}{" "}
          {stats
            ? ` (${stats.pages} pages, ${stats.panels} panels${stats.narration !== undefined ? `, ${stats.narration} narration lines` : ""})`
            : ""}
          {t("chapters.laterChaptersAreRenumbered")}
        </p>
        <p className="muted mt-2 text-sm">{t("chapters.generatedArtworkAndAudioStayInTheAssetsLibraryCh")} </p>
      </ConfirmDialog>
    </>
  );
}
