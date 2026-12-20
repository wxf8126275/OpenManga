import { ShotVideo } from "@openmanga/schemas";
import type { EditorPanel } from "../../../api/types.ts";
import { Field } from "../../../components/ui.tsx";
import { t } from "../../../i18n/index.tsx";
import { useProjectId } from "../../project/ProjectLayout.tsx";
import { PreviewVideoButton } from "../../video/VideoPreview.tsx";

const MOTIONS: [ShotVideo["motion"], string][] = [
  ["auto", t("pages.motionAuto")],
  ["static", t("pages.moveStatic")],
  ["push-in", t("pages.movePushIn")],
  ["pull-out", t("pages.movePullOut")],
  ["pan-left", t("pages.movePanLeft")],
  ["pan-right", t("pages.movePanRight")],
  ["pan-up", t("pages.movePanUp")],
  ["pan-down", t("pages.movePanDown")],
];

/** The panel as a video shot (panel cut): its camera move, the fade into it, and whether it is in the video at all. */
export function VideoShot({
  panel,
  locked,
  onPatch,
}: {
  panel: EditorPanel;
  locked: boolean;
  onPatch: (video: ShotVideo) => void;
}) {
  const projectId = useProjectId();
  const v = ShotVideo.parse(panel.video ?? {});
  const set = (patch: Partial<ShotVideo>) => onPatch({ ...v, ...patch });
  return (
    <fieldset disabled={locked} className="space-y-2 rounded-lg border border-[var(--border)] p-2">
      <div className="flex items-center gap-2">
        <span className="label mb-0">{t("pages.videoShot")}</span>
        <PreviewVideoButton
          projectId={projectId}
          scope={{ panelId: panel.id }}
          label={t("pages.previewShot")}
          title={t("pages.previewThisShot")}
          className="btn-ghost ml-auto text-xs"
        />
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Field label={t("pages.cameraMove")}>
          <select
            className="input text-xs"
            value={v.motion}
            onChange={(e) => set({ motion: e.target.value as ShotVideo["motion"] })}
          >
            {MOTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("pages.cutIntoThisShot")}>
          <select
            className="input text-xs"
            value={v.fade}
            onChange={(e) => set({ fade: e.target.value as ShotVideo["fade"] })}
          >
            <option value="auto">{t("pages.projectDefault")}</option>
            <option value="on">{t("pages.fadeThroughBlack")}</option>
            <option value="off">{t("pages.hardCut")}</option>
          </select>
        </Field>
      </div>
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" checked={v.disabled} onChange={(e) => set({ disabled: e.target.checked })} />
        {t("pages.leaveThisShotAndItsNarrationOutOfVideos")}{" "}
      </label>
      <Field label={t("pages.ownMinimumHoldS")} hint={t("pages.blankUsesTheExportsMinimumNeverShorterThanTheNar")}>
        <input
          key={`${panel.id}-${v.holdMs ?? ""}`}
          className="input text-xs"
          type="number"
          min={0.5}
          max={60}
          step={0.5}
          placeholder={t("pages.exportMinimumPlaceholder")}
          defaultValue={v.holdMs != null ? v.holdMs / 1000 : ""}
          onBlur={(e) => {
            const raw = e.target.value.trim();
            const holdMs = raw ? Math.min(60_000, Math.max(500, Math.round(Number(raw) * 1000))) : null;
            if (holdMs !== v.holdMs) set({ holdMs });
          }}
        />
      </Field>
    </fieldset>
  );
}
