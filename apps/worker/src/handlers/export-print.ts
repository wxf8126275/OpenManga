import { eq, pages, type projects } from "@openmanga/db";
import {
  type InteriorEntry,
  interiorSequence,
  KDP_TRIM_IN,
  measureText,
  outsideSafeZone,
  PAGE_SIZES_PT,
  PRINT_SPEC,
  type PrintIssue,
  trimSizeIn,
} from "@openmanga/domain";
import { inkCoverage, sharp } from "@openmanga/image-utils";
import { UnrecoverableError } from "@openmanga/queue";
import { loadRenderPage, printChapters, type RenderPage, renderCover, renderPageImage } from "@openmanga/services";
import type { WorkerDeps } from "../context.ts";
import type { ImagePage } from "../lib/pdf.ts";
import { fontReport, installedFonts, panelArtDpi, renderTocPage } from "../lib/print.ts";
import { mm, type Opts } from "./export-types.ts";

export async function* interiorPages(
  deps: WorkerDeps,
  opts: Opts,
  project: typeof projects.$inferSelect,
  chapterTitle: string,
) {
  const chs = await printChapters(deps.db, project.id, opts);
  if (!chs.length) throw new UnrecoverableError("No pages to export");
  const cover =
    project.coverAssetId && !KDP_TRIM_IN[opts.pdf.pageSize] ? await deps.assets.get(project.coverAssetId) : null;
  const { entries, toc } = interiorSequence(chs, {
    cover: Boolean(cover),
    toc: Boolean(opts.pdf.toc),
    rectoChapters: Boolean(opts.pdf.rectoChapters),
  });
  // Contents and blank pages take the size of the interior pages around them.
  const [first] = await deps.db
    .select({ width: pages.width, height: pages.height })
    .from(pages)
    .where(eq(pages.id, chs[0]!.pageIds[0]!));
  let size = { width: Math.round(first!.width * opts.scale), height: Math.round(first!.height * opts.scale) };
  const chapterOrder = new Map(chs.map((c) => [c.id, c.order]));
  for (const [index, entry] of entries.entries()) {
    const at = { index, total: entries.length, entry };
    if (entry.kind === "cover") {
      const png = await renderCover(
        await deps.assets.read(cover!),
        project.title,
        opts.chapterId ? chapterTitle : "",
        project.settings.author,
      );
      yield { ...at, page: imagePage(png, 1200, 1800, opts), size: { width: 1200, height: 1800 } };
    } else if (entry.kind === "toc") {
      const png = await renderTocPage(toc, size.width, size.height, project.language);
      yield { ...at, page: imagePage(png, size.width, size.height, opts, index), size };
    } else if (entry.kind === "blank") {
      yield { ...at, page: imagePage(undefined, size.width, size.height, opts, index), size };
    } else {
      const render = await loadRenderPage(
        deps.db,
        deps.assets.storage,
        entry.pageId,
        project.readingDirection,
        opts.language,
      );
      const img = await renderPageImage(render, "png", { scale: opts.scale });
      size = { width: img.width, height: img.height };
      yield {
        ...at,
        page: imagePage(img.data, img.width, img.height, opts, index),
        size,
        render,
        chapter: chapterOrder.get(entry.chapterId),
      };
    }
  }
}

export type PreflightPage = {
  /** 1-based PDF page. */
  page: number;
  kind: InteriorEntry["kind"];
  pageId?: string;
  chapter?: number;
  order?: number;
  /** The page image's resolution where it prints. */
  imageDpi?: number;
  /** The lowest resolution of any panel's art where it prints. */
  artDpi?: number | null;
  /** Total ink of the darkest 0.5 mm area, C+M+Y+K in percent. */
  inkPct?: number;
  /** Mean colour change of the CMYK soft proof, 0–100. */
  shiftPct?: number;
  /** Lettering outside the safe area: the first words of each. */
  textOutsideSafe?: string[];
};

/**
 * The print preflight of the interior the PDF export would write with the same options: each page's effective
 * resolution (page image and panel art), total ink, colour shift through CMYK, lettering outside the safe area, the
 * fonts the lettering uses, and the page count's parity. Measured on the rendered pages, never on guesses.
 */
export async function preflight(
  deps: WorkerDeps,
  opts: Opts,
  project: typeof projects.$inferSelect,
  chapterTitle: string,
  progress: (p: number) => Promise<void>,
) {
  const kdp = Boolean(KDP_TRIM_IN[opts.pdf.pageSize]);
  const grey = project.colorMode !== "full_color";
  const rtl = (opts.pdf.readingDirection ?? project.readingDirection) === "rtl";
  const bleed = mm(opts.pdf.bleedMm);
  const fontUses = new Map<string, number>();
  const rows: PreflightPage[] = [];
  let total = 0;
  for await (const p of interiorPages(deps, opts, project, chapterTitle)) {
    total = p.total;
    const row: PreflightPage = { page: p.index + 1, kind: p.entry.kind };
    const pg = p.page;
    if (pg.png) {
      const printedIn = pg.image.width / 72;
      row.imageDpi = Math.round(p.size.width / printedIn);
      // 0.5 mm areas: a press cares about patches of ink, not single pixels.
      const ink = await inkCoverage(pg.png, printedIn * 25.4 * 2, grey);
      row.inkPct = ink.maxInkPct;
      row.shiftPct = ink.shiftPct;
    }
    const r: RenderPage | undefined = "render" in p ? p.render : undefined;
    if (r && p.entry.kind === "page") {
      Object.assign(row, { pageId: p.entry.pageId, chapter: "chapter" in p ? p.chapter : undefined, order: r.order });
      let low: number | null = null;
      for (const panel of r.panels) {
        if (!panel.art) continue;
        const meta = await sharp(panel.art).metadata();
        if (!meta.width || !meta.height) continue;
        const dpi = panelArtDpi(meta, panel.frame, panel.imageTransform, r, pg.image.width / 72);
        low = low === null ? dpi : Math.min(low, dpi);
      }
      row.artDpi = low;
      const lettering = [
        ...r.bubbles.map((b) => ({
          text: b.text,
          x: b.bubble.x,
          y: b.bubble.y,
          width: b.bubble.width,
          height: b.bubble.height,
        })),
        // An SFX's box from its anchor (its centre) and the width its letters take.
        ...r.sfx.map((s) => {
          const size = s.style.fontSize * s.style.scale;
          const w = measureText(s.text, size) / r.width;
          const h = size / r.height;
          return { text: s.text, x: s.style.x - w / 2, y: s.style.y - h, width: w, height: h };
        }),
      ];
      const trim = pg.trimBox ?? { x: bleed, y: bleed, width: pg.width - 2 * bleed, height: pg.height - 2 * bleed };
      const outside = outsideSafeZone(lettering, {
        image: pg.image,
        trim,
        kdp,
        pageCount: p.total,
        index: p.index,
        rtl,
      });
      if (outside.length) row.textOutsideSafe = outside.map((o) => o.text.slice(0, 40));
      for (const f of [...r.bubbles.map((b) => b.bubble.font), ...r.sfx.map((s) => s.style.font)])
        fontUses.set(f, (fontUses.get(f) ?? 0) + 1);
    }
    rows.push(row);
    await progress((p.index + 1) / p.total);
  }

  const fonts = fontReport(fontUses, await installedFonts());
  const issues: PrintIssue[] = [];
  const list = (pages: number[]) =>
    pages.length > 12 ? `${pages.slice(0, 12).join(", ")} and ${pages.length - 12} more` : pages.join(", ");
  const minDpi = PRINT_SPEC.minDpi;
  const lowDpi = rows.filter((r) => Math.min(r.imageDpi ?? minDpi, r.artDpi ?? minDpi) < minDpi);
  if (lowDpi.length) {
    const lowest = Math.min(...lowDpi.map((r) => Math.min(r.imageDpi ?? minDpi, r.artDpi ?? minDpi)));
    issues.push({
      code: "low_dpi",
      severity: "warn",
      message: `Page ${list(lowDpi.map((r) => r.page))} print${lowDpi.length > 1 ? "" : "s"} below ${minDpi} DPI (lowest ${lowest}). Raise the export scale or use larger art.`,
    });
  }
  const inky = rows.filter((r) => (r.inkPct ?? 0) > PRINT_SPEC.inkLimitPct);
  if (inky.length)
    issues.push({
      code: "ink_over_limit",
      severity: "warn",
      message: `Page ${list(inky.map((r) => r.page))} go${inky.length > 1 ? "" : "es"} over ${PRINT_SPEC.inkLimitPct}% total ink (most ${Math.max(...inky.map((r) => r.inkPct!))}%): dark areas may smear or take long to dry.`,
    });
  const unsafe = rows.filter((r) => r.textOutsideSafe?.length);
  if (unsafe.length)
    issues.push({
      code: "text_outside_safe",
      severity: "warn",
      message: `Lettering on page ${list(unsafe.map((r) => r.page))} reaches outside the safe area and may be trimmed or lost in the binding.`,
    });
  if (kdp && total < PRINT_SPEC.minPages)
    issues.push({
      code: "page_count_low",
      severity: "warn",
      message: `${total} pages: KDP prints paperbacks of ${PRINT_SPEC.minPages} pages or more.`,
    });
  if (total % 2)
    issues.push({
      code: "odd_page_count",
      severity: "info",
      message: `${total} pages, an odd count: a printed book adds a blank last page.`,
    });
  for (const f of fonts.filter((f) => f.installed === false))
    issues.push({
      code: "font_missing",
      severity: "warn",
      message: `"${f.family}" is not installed on the render server, so its lettering was drawn in Comic Neue or DejaVu Sans instead.`,
    });
  issues.push({
    code: "fonts_rasterized",
    severity: "info",
    message: `The PDF holds page images only: lettering is drawn into the pixels at the page's resolution, so no font needs embedding.`,
  });
  const shifted = rows.reduce<PreflightPage | null>((a, r) => ((r.shiftPct ?? 0) > (a?.shiftPct ?? 0) ? r : a), null);
  return {
    pageCount: total,
    evenPageCount: total % 2 === 0,
    pageSize: opts.pdf.pageSize,
    trimIn: trimSizeIn(opts.pdf.pageSize),
    inkModel: grey ? "black ink only (greyscale interior)" : "CMYK, libvips's built-in generic press profile",
    inkLimitPct: PRINT_SPEC.inkLimitPct,
    minDpi,
    lowestDpi: Math.min(...rows.flatMap((r) => [r.imageDpi, r.artDpi ?? undefined]).filter((v) => v !== undefined)),
    maxInkPct: Math.max(0, ...rows.map((r) => r.inkPct ?? 0)),
    mostShiftedPage: shifted?.pageId
      ? { page: shifted.page, pageId: shifted.pageId, shiftPct: shifted.shiftPct }
      : null,
    fonts,
    issues,
    pages: rows,
  };
}

/** Page size and image placement in points, for the page size, margins and bleed the export asked for. */
export function imagePage(
  png: Uint8Array | undefined,
  pxW: number,
  pxH: number,
  opts: Opts,
  /** Interior page index, for which edge is the outside one in a KDP book. */
  index = 0,
): ImagePage {
  const kdp = KDP_TRIM_IN[opts.pdf.pageSize];
  if (kdp) {
    // Full bleed to KDP's spec: the art covers the whole page (cropping a sliver at the edges) and the trim box
    // marks where the book is cut — bleed on the outside edge, which is the right of a recto (odd) page.
    const [tw, th] = [kdp[0] * 72, kdp[1] * 72];
    const [width, height] = [tw + 9, th + 18];
    const k = Math.max(width / pxW, height / pxH);
    return {
      png,
      width,
      height,
      image: { x: (width - pxW * k) / 2, y: (height - pxH * k) / 2, width: pxW * k, height: pxH * k },
      trimBox: { x: index % 2 === 0 ? 0 : 9, y: 9, width: tw, height: th },
      bleedBox: { x: 0, y: 0, width, height },
    };
  }
  const bleed = mm(opts.pdf.bleedMm);
  const margin = mm(opts.pdf.marginMm);
  let pageW: number;
  let pageH: number;
  if (opts.pdf.pageSize === "source") {
    pageW = (pxW / opts.pdf.dpi) * 72 + (margin + bleed) * 2;
    pageH = (pxH / opts.pdf.dpi) * 72 + (margin + bleed) * 2;
  } else {
    const [w, h] = PAGE_SIZES_PT[opts.pdf.pageSize] ?? PAGE_SIZES_PT.A4!;
    pageW = w + bleed * 2;
    pageH = h + bleed * 2;
  }
  const availW = pageW - (margin + bleed) * 2;
  const availH = pageH - (margin + bleed) * 2;
  const k = Math.min(availW / pxW, availH / pxH);
  const w = pxW * k;
  const h = pxH * k;
  return { png, width: pageW, height: pageH, image: { x: (pageW - w) / 2, y: (pageH - h) / 2, width: w, height: h } };
}
