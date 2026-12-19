import type { exportJobs } from "@openmanga/db";
import type { PaperType } from "@openmanga/domain";
import type { VideoOptions } from "../lib/video.ts";

export type ExportJob = typeof exportJobs.$inferSelect;
export type Opts = {
  kind: ExportJob["kind"];
  chapterId: string | null;
  pageIds?: string[];
  /** video_shorts, carousel, quote_image: the picked panels. */
  panelIds?: string[];
  label?: string;
  /** A platform target (export-targets) whose limits are checked against the files made. */
  target?: string;
  /** Ship a provenance record (json and md) with the files. */
  provenance?: boolean;
  social?: { title: string; caption: string };
  still?: { aspect: "1:1" | "4:5"; text: string };
  scale: number;
  jpgQuality: number;
  pdf: {
    pageSize: string;
    marginMm: number;
    bleedMm: number;
    dpi: number;
    readingDirection?: "ltr" | "rtl" | "vertical";
    rectoChapters?: boolean;
    toc?: boolean;
    metadata?: { title?: string; author?: string; subject?: string; keywords?: string[]; language?: string };
  };
  print?: { paper?: PaperType; pageCount?: number; paperThicknessMm?: number };
  webtoon: {
    width?: number;
    gap?: number;
    split: boolean;
    maxChunkHeight?: number;
    exactHeight?: boolean;
    format: "png" | "jpg";
  };
  audio: { format: "wav" | "mp3" | "ogg"; normalize: boolean };
  includeAssets: boolean;
  language?: string;
  video?: Partial<VideoOptions>;
};

export class ExportCancelled extends Error {}
export const safeName = (s: string) =>
  s
    .replace(/[^\w\- ]+/g, "")
    .trim()
    .replace(/\s+/g, "_")
    .slice(0, 60) || "export";
export const mm = (v: number) => (v / 25.4) * 72;
