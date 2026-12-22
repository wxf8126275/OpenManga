/**
 * The fixed words an export writes into its own files (PSD layer names, a PDF contents page, chapter titles in a
 * video's timestamps, a fallback title). They follow the project's language; the user's own names never change.
 */
import { normalizeServerLang, type ServerLang } from "./server-messages.ts";

export type ExportLabelKey =
  | "background"
  | "panels"
  | "panel"
  | "guide"
  | "art"
  | "frame"
  | "dialogue"
  | "sfx"
  | "effectsGroup"
  | "captionsGroup"
  | "narration"
  | "contents"
  | "chapter"
  | "untitled";

const LABELS: Record<ExportLabelKey, Record<ServerLang, string>> = {
  background: { en: "Background", zh: "背景" },
  panels: { en: "Panels", zh: "分镜" },
  panel: { en: "Panel", zh: "分镜" },
  guide: { en: "Layout guide", zh: "构图参考" },
  art: { en: "Art", zh: "画面" },
  frame: { en: "Frame", zh: "边框" },
  dialogue: { en: "Dialogue", zh: "对白" },
  sfx: { en: "SFX", zh: "音效" },
  effectsGroup: { en: "Effects", zh: "音效" },
  captionsGroup: { en: "Captions", zh: "字幕" },
  narration: { en: "Narration", zh: "旁白" },
  contents: { en: "Contents", zh: "目录" },
  chapter: { en: "Chapter {n}", zh: "第 {n} 章" },
  untitled: { en: "Untitled", zh: "未命名" },
};

/** One fixed export word in the project's language; an unknown key is returned unchanged. */
export function exportLabel(key: ExportLabelKey, language: string | null | undefined): string {
  const entry = LABELS[key];
  if (!entry) return key;
  return entry[normalizeServerLang(language)];
}

/** "Panel 3" / "分镜 3". */
export function exportPanelName(order: number, language: string | null | undefined): string {
  return `${exportLabel("panel", language)} ${order}`;
}

/** "Chapter 2: The Gate" / "第 2 章：门". */
export function exportChapterTitle(order: number, title: string, language: string | null | undefined): string {
  const head = exportLabel("chapter", language).replace("{n}", String(order));
  return title ? `${head}${normalizeServerLang(language) === "zh" ? "：" : ": "}${title}` : head;
}

/** "Chapter 2" alone, the timestamp label for a chapter with no title. */
export function exportChapterLabel(order: number, language: string | null | undefined): string {
  return exportLabel("chapter", language).replace("{n}", String(order));
}
