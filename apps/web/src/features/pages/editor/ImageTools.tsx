import { useState } from "react";
import { post } from "../../../api/client.ts";
import { useAction } from "../../../api/hooks.ts";
import { t } from "../../../i18n/index.tsx";
import { AiChip, useAiBody } from "../../ai/AiPicker.tsx";
import { useBoard } from "../../board/BoardPage.tsx";
import { useProjectId } from "../../project/ProjectLayout.tsx";

/**
 * Image tools on the panel's artwork. Quick ones run at once and free; AI ones are masked edits of the whole picture
 * (or of the area outpainting adds). Each makes a new version, so the previous one is a click away in Versions.
 */
export function ImageTools({
  panelId,
  cast,
  hasArt,
  locked,
  invalidate,
}: {
  panelId: string;
  cast: string[];
  hasArt: boolean;
  locked: boolean;
  invalidate: readonly (readonly unknown[])[];
}) {
  const projectId = useProjectId();
  const board = useBoard(projectId);
  const aiImage = useAiBody("image");
  const [palette, setPalette] = useState("");
  const [light, setLight] = useState("");
  const [who, setWho] = useState("");
  const [expression, setExpression] = useState("");
  const [aspect, setAspect] = useState("9:16");
  const run = useAction((body: Record<string, unknown>) => post<{ job?: unknown }>(`/panels/${panelId}/tools`, body), {
    invalidate,
    success: (r) => (r.job ? t("pages.editQueuedTheResultBecomesANewVersion") : t("pages.doneANewVersionIsActive")),
  });
  const ai = (body: Record<string, unknown>) => run.mutate({ ...body, ...aiImage() });
  const off = !hasArt || locked || run.isPending;
  const btn = "btn-secondary px-2 py-1 text-xs";
  return (
    <details className="rounded-lg border border-[var(--border)] p-2">
      <summary className="cursor-pointer text-sm font-medium">{t("pages.imageTools")}</summary>
      <div className="mt-2 space-y-2 text-xs">
        {!hasArt && <p className="muted">{t("pages.drawThePanelFirst")}</p>}
        <div className="label mb-0">{t("pages.quickNoAIFree")}</div>
        <div className="flex flex-wrap gap-1">
          <button type="button" className={btn} disabled={off} onClick={() => run.mutate({ tool: "upscale" })}>
            {t("pages.upscale2x")}{" "}
          </button>
          <button type="button" className={btn} disabled={off} onClick={() => run.mutate({ tool: "lineart" })}>
            {t("pages.lineArt")}{" "}
          </button>
        </div>
        {Boolean(board.data?.length) && (
          <div className="flex gap-1">
            <select
              className="input py-1 text-xs"
              aria-label={t("pages.paletteFrom")}
              value={palette}
              onChange={(e) => setPalette(e.target.value)}
            >
              <option value="">{t("pages.paletteFromABoardImage")}</option>
              {board.data?.map((b, i) => (
                <option key={b.id} value={b.assetId}>
                  {b.note || t("pages.boardImage", { index: i + 1 })}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={btn}
              disabled={off || !palette}
              onClick={() => run.mutate({ tool: "palette", paletteAssetId: palette })}
            >
              {t("pages.applyPalette")}{" "}
            </button>
          </div>
        )}
        <div className="flex items-center">
          <span className="label mr-auto mb-0">{t("pages.withAIAMaskedEdit")}</span>
          <AiChip cap="image" />
        </div>
        <div className="flex flex-wrap gap-1">
          <button type="button" className={btn} disabled={off} onClick={() => ai({ tool: "repair" })}>
            {t("pages.repairFacesDetails")}{" "}
          </button>
          <button type="button" className={btn} disabled={off} onClick={() => ai({ tool: "background" })}>
            {t("pages.removeBackground")}{" "}
          </button>
          <button type="button" className={btn} disabled={off} onClick={() => ai({ tool: "colorize" })}>
            {t("pages.colourise")}{" "}
          </button>
        </div>
        <div className="flex gap-1">
          <input
            className="input py-1 text-xs"
            placeholder={t("pages.lightWarmSunsetFromTheLeft")}
            aria-label={t("pages.newLight")}
            value={light}
            onChange={(e) => setLight(e.target.value)}
          />
          <button
            type="button"
            className={btn}
            disabled={off || light.trim().length < 3}
            onClick={() => ai({ tool: "relight", light })}
          >
            {t("pages.relight")}{" "}
          </button>
        </div>
        {cast.length > 0 && (
          <div className="flex gap-1">
            <select
              className="input w-auto py-1 text-xs"
              aria-label={t("pages.whoseExpression")}
              value={who}
              onChange={(e) => setWho(e.target.value)}
            >
              <option value="">{t("pages.who")}</option>
              {cast.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <input
              className="input py-1 text-xs"
              placeholder={t("pages.expressionATiredSmile")}
              aria-label={t("pages.newExpression")}
              value={expression}
              onChange={(e) => setExpression(e.target.value)}
            />
            <button
              type="button"
              className={btn}
              disabled={off || !who || expression.trim().length < 2}
              onClick={() => ai({ tool: "expression", character: who, expression })}
            >
              {t("pages.change")}{" "}
            </button>
          </div>
        )}
        <div className="flex gap-1">
          <select
            className="input w-auto py-1 text-xs"
            aria-label={t("pages.outpaintTo")}
            value={aspect}
            onChange={(e) => setAspect(e.target.value)}
          >
            {["9:16", "16:9", "1:1", "4:5", "2:3"].map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <button type="button" className={btn} disabled={off} onClick={() => ai({ tool: "outpaint", aspect })}>
            {t("pages.outpaintWidenInsteadOfCrop")}{" "}
          </button>
        </div>
      </div>
    </details>
  );
}
