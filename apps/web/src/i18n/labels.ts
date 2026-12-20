import { type ExportTarget, RETENTION_LABELS, type RetentionKind, type ShotRun } from "@openmanga/domain/browser";
import { IMAGE_ASPECTS, type ImageAspectKey } from "@openmanga/schemas";
import type { MessageKey } from "./en.ts";
import { en } from "./en.ts";
import { localeFor } from "./format.ts";
import { type Lang, translate, type Vars } from "./index.tsx";

function lookup(lang: Lang, key: string, fallback: string, vars?: Vars): string {
  if (!(key in en)) return fallback;
  return translate(lang, key as MessageKey, vars);
}

/** Human label for a status/state code; unknown codes fall back to the raw underscored text. */
export function statusLabel(status: string, lang: Lang): string {
  const fallback = status.replace(/_/g, " ");
  return lookup(lang, `status.${status}`, fallback);
}

export function localizedLanguageName(code: string, lang: Lang): string {
  const base = code.split(/[-_]/)[0] || code;
  try {
    return new Intl.DisplayNames([localeFor(lang)], { type: "language" }).of(base) ?? code;
  } catch {
    return code;
  }
}

export function exportTargetCopy(target: ExportTarget, lang: Lang): { label: string; notes: string[] } {
  const ns = `labels.exportTarget.${target.key}`;
  return {
    label: lookup(lang, `${ns}.label`, target.label),
    notes: target.notes.map((note, i) => lookup(lang, `${ns}.note${i}`, note)),
  };
}

export function retentionLabel(kind: RetentionKind, lang: Lang): string {
  return lookup(lang, `labels.retention.${kind}`, RETENTION_LABELS[kind] ?? kind);
}

export function imageAspectLabel(key: ImageAspectKey, lang: Lang): string {
  const aspect = IMAGE_ASPECTS.find((a) => a.key === key);
  return lookup(lang, `labels.imageAspect.${key}.label`, aspect?.label ?? key);
}

export function imageAspectHint(key: ImageAspectKey, lang: Lang): string {
  const aspect = IMAGE_ASPECTS.find((a) => a.key === key);
  return lookup(lang, `labels.imageAspect.${key}.hint`, aspect?.hint ?? "");
}

export function productionPresetCopy(
  preset: { key: string; name: string; description?: string },
  lang: Lang,
): { name: string; description: string } {
  return {
    name: lookup(lang, `labels.productionPreset.${preset.key}.name`, preset.name),
    description: lookup(lang, `labels.productionPreset.${preset.key}.description`, preset.description ?? ""),
  };
}

export function stylePresetName(preset: { key: string; name: string }, lang: Lang): string {
  return lookup(lang, `labels.stylePreset.${preset.key}`, preset.name);
}

function shotTypeLabel(shotType: string, lang: Lang): string {
  return lookup(lang, `labels.shotType.${shotType}`, shotType);
}

function angleLabel(angle: string, lang: Lang): string {
  return lookup(lang, `labels.cameraAngle.${angle}`, angle);
}

export function describeShotRunLocalized(run: ShotRun, lang: Lang): string {
  const shotType = shotTypeLabel(run.shotType, lang);
  const vars = { count: run.panelIds.length, shotType };
  if (run.kind === "framing" && run.cameraAngle) {
    return translate(lang, "labels.shotRunFraming", {
      ...vars,
      angle: angleLabel(run.cameraAngle, lang),
    });
  }
  return translate(lang, "labels.shotRunSize", vars);
}
