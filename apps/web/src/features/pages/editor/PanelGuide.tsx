import type { PanelGuide } from "@openmanga/schemas";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, PencilLine, Trash2 } from "lucide-react";
import { useState } from "react";
import { api, patch, post } from "../../../api/client.ts";
import { useAction } from "../../../api/hooks.ts";
import type { EditorPanel } from "../../../api/types.ts";
import { AssetImage, clsx, Field, Spinner, toast } from "../../../components/ui.tsx";
import { t } from "../../../i18n/index.tsx";
import { BoardGuidePicker } from "../../board/BoardPicker.tsx";
import { DescribePose } from "./DescribePose.tsx";
import { GuideDrawer } from "./GuideDrawer.tsx";

/** A rough sketch, pose or thumbnail for this panel, sent with its generation as a layout reference. */
export function LayoutGuide({
  panel,
  locked,
  aspect,
  invalidate,
}: {
  panel: EditorPanel;
  locked: boolean;
  aspect: number;
  invalidate: readonly (readonly unknown[])[];
}) {
  const qc = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const g = panel.guide;
  const guideTool = useAction((tool: "clean" | "lineart") => post(`/panels/${panel.id}/guide/tools`, { tool }), {
    invalidate,
    success: t("pages.guideTidied"),
  });
  const setGuide = useAction((guide: PanelGuide | null) => patch(`/panels/${panel.id}`, { guide }), {
    invalidate,
    success: t("pages.layoutGuideSaved"),
  });
  const upload = async (file: File) => {
    setUploading(true);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("strength", g?.strength ?? "loose");
      await api(`/panels/${panel.id}/guide`, { method: "POST", body: form });
      toast.success(t("pages.layoutGuideSet"));
      for (const key of invalidate) qc.invalidateQueries({ queryKey: key });
    } catch (e) {
      toast.error(e);
    } finally {
      setUploading(false);
    }
  };
  return (
    <fieldset disabled={locked} className="space-y-2 rounded-lg border border-[var(--border)] p-2">
      <div className="label mb-0">{t("pages.layoutGuide")}</div>
      <p className="muted text-xs">{t("pages.aRoughSketchStickFigurePoseOrThumbnailGenerateAn")} </p>
      <div className="flex items-center gap-2">
        {g && (
          <AssetImage
            assetId={g.assetId}
            alt={t("pages.layoutGuide")}
            fit="contain"
            className="size-20 shrink-0 rounded border border-[var(--border)]"
          />
        )}
        <div className="flex min-w-0 flex-1 flex-wrap gap-1">
          <label
            className={clsx(
              "btn-secondary cursor-pointer text-xs",
              (uploading || locked) && "pointer-events-none opacity-50",
            )}
          >
            {uploading ? <Spinner /> : <ImagePlus className="size-3.5" />}{" "}
            {g ? t("pages.replaceSketch") : t("pages.uploadSketch")}
            <input
              type="file"
              className="sr-only"
              accept="image/png,image/jpeg,image/webp"
              disabled={uploading || locked}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void upload(f);
                e.target.value = "";
              }}
            />
          </label>
          <button
            type="button"
            className="btn-secondary text-xs"
            disabled={uploading || locked}
            onClick={() => setDrawing(true)}
          >
            <PencilLine className="size-3.5" /> {g ? t("pages.editDrawing") : t("pages.drawGuide")}
          </button>
          {g && (
            <>
              <button
                type="button"
                className="btn-secondary text-xs"
                disabled={uploading || locked || guideTool.isPending}
                title={t("pages.greyPaperAndSmudgesToWhiteStrokesToSolidBlack")}
                onClick={() => guideTool.mutate("clean")}
              >
                {t("pages.cleanUp")}{" "}
              </button>
              <button
                type="button"
                className="btn-secondary text-xs"
                disabled={uploading || locked || guideTool.isPending}
                title={t("pages.keepOnlyTheLinesOfThePicture")}
                onClick={() => guideTool.mutate("lineart")}
              >
                {t("pages.lineArt")}{" "}
              </button>
            </>
          )}
          <BoardGuidePicker
            panelId={panel.id}
            strength={g?.strength ?? "loose"}
            disabled={uploading || locked}
            invalidate={invalidate}
          />
          {g && (
            <button
              type="button"
              className="btn-ghost text-xs text-red-500"
              disabled={setGuide.isPending}
              onClick={() => setGuide.mutate(null)}
            >
              <Trash2 className="size-3.5" /> {t("project.remove")}{" "}
            </button>
          )}
        </div>
      </div>
      {g && (
        <Field label={t("pages.howCloselyToFollowIt")}>
          <select
            className="input text-xs"
            value={g.strength}
            onChange={(e) => setGuide.mutate({ ...g, strength: e.target.value as PanelGuide["strength"] })}
          >
            <option value="loose">{t("pages.looselyThePanelDescriptionWinsWhereTheyDiffer")}</option>
            <option value="strict">{t("pages.strictlyKeepItsCompositionFramingAndPoses")}</option>
          </select>
        </Field>
      )}
      {g && (
        <Field label={t("pages.poseInWordsOptional")}>
          <textarea
            key={`${panel.id}-${g.pose ?? ""}`}
            className="input text-xs"
            rows={2}
            maxLength={800}
            placeholder={t("pages.guidePlaceholder")}
            defaultValue={g.pose ?? ""}
            onBlur={(e) => {
              const pose = e.target.value.trim();
              if (pose !== (g.pose ?? "")) setGuide.mutate({ ...g, pose });
            }}
          />
        </Field>
      )}
      {g && (
        <DescribePose
          panelId={panel.id}
          current={g.pose ?? ""}
          disabled={locked}
          onApply={(pose) => setGuide.mutate({ ...g, pose })}
        />
      )}
      {drawing && (
        <GuideDrawer
          panelId={panel.id}
          aspect={aspect}
          guide={g ?? null}
          artworkId={panel.artwork?.id ?? null}
          onClose={() => setDrawing(false)}
          onSaved={() => {
            for (const key of invalidate) qc.invalidateQueries({ queryKey: key });
          }}
        />
      )}
    </fieldset>
  );
}
