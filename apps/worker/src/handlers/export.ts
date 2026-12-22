import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { AUDIO_MIME, concatWav, ffmpegConvert, parseWav } from "@openmanga/audio";
import {
  and,
  asc,
  assets,
  audioAssets,
  chapters,
  desc,
  eq,
  exportJobs,
  exportsTable,
  inArray,
  isNull,
  narrationLines,
  narrationSegments,
  pages,
  panels,
  projects,
  sql,
} from "@openmanga/db";
import {
  buildTimeline,
  checkExportTarget,
  chunkStrip,
  exportChapterTitle,
  exportLabel,
  exportTarget,
  type SeamedBlock,
  SHORTS_DEFAULT_MS,
  stillSize,
  trimSizeIn,
  youtubeChapters,
} from "@openmanga/domain";
import { sharp } from "@openmanga/image-utils";
import { type Job, UnrecoverableError } from "@openmanga/queue";
import {
  altTextFor,
  appBuild,
  buildProvenance,
  loadRenderPage,
  planVideoShots,
  printCoverCheck,
  provenanceMarkdown,
  type RenderPage,
  renderCover,
  renderPageImage,
  renderPanelWithEffects,
  renderQuoteImage,
  renderStrip,
  renderThumbnail,
  renderWebtoonBlocks,
  sweepRenderSections,
} from "@openmanga/services";
import { sha256Hex, withTempDir } from "@openmanga/storage";
import type { WorkerDeps } from "../context.ts";
import { type BookImage, type BookMeta, writeBook } from "../lib/ebook.ts";
import { pageLayers, psdTree, type Raster, rasterPng, rgbPixels } from "../lib/layers.ts";
import { PdfWriter } from "../lib/pdf.ts";
import { coverGuides, renderPrintCover } from "../lib/print.ts";
import { writePsd } from "../lib/psd.ts";
import { renderPageCutVideo, renderPanelCutVideo, type VideoOptions } from "../lib/video.ts";
import { ZipWriter } from "../lib/zip.ts";
import { buildAgentPackage } from "./agent-package.ts";
import { interiorPages, preflight } from "./export-print.ts";
import { ExportCancelled, type ExportJob, type Opts, safeName } from "./export-types.ts";
import { importProject } from "./import.ts";
import { buildInterchange } from "./project-interchange.ts";
import { publishToZernio } from "./zernio.ts";

export type { PreflightPage } from "./export-print.ts";
export { buildInterchange } from "./project-interchange.ts";

export async function processExport(deps: WorkerDeps, bullJob: Job) {
  const id = String(bullJob.data.exportJobId);
  const [job] = await deps.db.select().from(exportJobs).where(eq(exportJobs.id, id));
  if (!job || job.status === "completed" || job.status === "cancelled") return;
  const opts = job.options as unknown as Opts;
  const publish = (status: string, progress: number, failureReason?: string | null) =>
    deps.events.publish(job.projectId, { type: "export.updated", exportJobId: id, status, progress, failureReason });
  // Only from a state that may run: a cancel written after the read above (the worker had already taken the job off
  // its queue, so the cancel could not remove it) must not be overwritten by "processing" and rendered anyway.
  const [started] = await deps.db
    .update(exportJobs)
    .set({ status: "processing", startedAt: new Date(), attempts: sql`${exportJobs.attempts} + 1` })
    .where(and(eq(exportJobs.id, id), inArray(exportJobs.status, ["queued", "processing"])))
    .returning({ id: exportJobs.id });
  if (!started) {
    const [cancelled] = await deps.db
      .update(exportJobs)
      .set({ status: "cancelled", finishedAt: new Date() })
      .where(and(eq(exportJobs.id, id), eq(exportJobs.status, "cancel_requested")))
      .returning({ id: exportJobs.id });
    if (cancelled) await publish("cancelled", job.progress);
    return;
  }
  await publish("processing", 0);
  const progress = async (p: number) => {
    const [row] = await deps.db
      .update(exportJobs)
      .set({ progress: p })
      .where(eq(exportJobs.id, id))
      .returning({ status: exportJobs.status });
    // "cancelled" too: a redelivery that found the cancel request (this runner looked dead) has already closed it.
    if (row?.status === "cancel_requested" || row?.status === "cancelled") throw new ExportCancelled();
    await publish("processing", p);
  };
  try {
    // Project import rides the render queue: it restores into job.projectId instead of producing files.
    if (job.kind === "project_import" || job.kind === "social_publish") {
      const result =
        job.kind === "project_import"
          ? await importProject(deps, job, progress)
          : await publishToZernio(deps, job, progress);
      await deps.db
        .update(exportJobs)
        .set({ status: "completed", progress: 1, finishedAt: new Date(), failureReason: null, result })
        .where(eq(exportJobs.id, id));
      await publish("completed", 1);
      return result;
    }
    await mkdir(deps.config.TEMP_ROOT, { recursive: true });
    const [project] = await deps.db.select().from(projects).where(eq(projects.id, job.projectId));
    if (!project) throw new UnrecoverableError("Project no longer exists");
    // Files built on disk (video, PDF, archives) are stored from the temp dir, so everything happens before it is removed.
    const files = await withTempDir(deps.config.TEMP_ROOT, async (dir) => {
      const files = await buildExport(deps, job, opts, project, progress, dir);
      // A provenance record of this output, next to it.
      if (opts.provenance && files.length) {
        const record = await buildProvenance(
          deps.db,
          project.id,
          { chapterId: opts.chapterId, pageIds: opts.pageIds },
          appBuild(),
        );
        const stem = `${files[0]!.name.replace(/\.[^.]+$/, "")}_provenance`;
        files.push(
          {
            name: `${stem}.json`,
            data: new TextEncoder().encode(JSON.stringify(record, null, 2)),
            mime: "application/json",
          },
          { name: `${stem}.md`, data: new TextEncoder().encode(provenanceMarkdown(record)), mime: "text/markdown" },
        );
      }
      // A platform target's limits against what was actually made (sizes, image heights, length).
      const target = opts.target ? exportTarget(opts.target) : undefined;
      if (target) {
        const sized = await Promise.all(
          files.map(async (f) => ({ ...f, bytes: "data" in f ? f.data.byteLength : Bun.file(f.path).size })),
        );
        const media = sized.filter((f) => !/\.(txt|srt)$|_provenance\.(json|md)$/.test(f.name));
        const issues = checkExportTarget(target, {
          durationMs: media.find((f) => f.durationMs)?.durationMs,
          files: media.map((f) => ({ name: f.name, bytes: f.bytes })),
          images: media.flatMap(
            (f) =>
              f.parts ??
              (f.mime.startsWith("image/") ? [{ name: f.name, width: f.width, height: f.height, bytes: f.bytes }] : []),
          ),
        });
        await deps.db
          .update(exportJobs)
          .set({
            result: sql`coalesce(${exportJobs.result}, '{}'::jsonb) || ${JSON.stringify({
              targetCheck: { target: target.key, label: target.label, issues },
            })}::jsonb`,
          })
          .where(eq(exportJobs.id, id));
      }
      await deps.db.transaction(async (tx) => {
        for (const f of files) {
          const asset = await deps.assets.store(
            {
              projectId: job.projectId,
              ownerUserId: job.userId,
              type: "export",
              ...("path" in f ? { filePath: f.path } : { data: f.data }),
              mimeType: f.mime,
              width: f.width ?? null,
              height: f.height ?? null,
              durationMs: f.durationMs ?? null,
              metadata: { exportJobId: id, kind: job.kind, fileName: f.name },
            },
            tx,
          );
          await tx.insert(exportsTable).values({
            projectId: job.projectId,
            exportJobId: id,
            assetId: asset.id,
            kind: job.kind,
            fileName: f.name,
            expiresAt: new Date(Date.now() + 30 * 86400_000),
          });
        }
        // Only a job still running is completed; one cancelled meanwhile rolls back its files with this transaction.
        const [done] = await tx
          .update(exportJobs)
          .set({ status: "completed", progress: 1, finishedAt: new Date(), failureReason: null })
          .where(and(eq(exportJobs.id, id), eq(exportJobs.status, "processing")))
          .returning({ id: exportJobs.id });
        if (!done) throw new ExportCancelled();
      });
      return files;
    });
    await publish("completed", 1);
    return { files: files.map((f) => f.name) };
  } catch (e) {
    if (e instanceof ExportCancelled) {
      await deps.db
        .update(exportJobs)
        .set({ status: "cancelled", finishedAt: new Date() })
        .where(eq(exportJobs.id, id));
      await publish("cancelled", 0);
      return;
    }
    const message = e instanceof Error ? e.message : String(e);
    deps.logger.error("export failed", {
      exportJobId: id,
      error: message,
      stack: e instanceof Error ? e.stack : undefined,
    });
    // Imports delete their upload and a publish may already be live, so neither retries.
    const isImport = job.kind === "project_import" || job.kind === "social_publish";
    const final =
      isImport || e instanceof UnrecoverableError || bullJob.attemptsMade + 1 >= (bullJob.opts.attempts ?? 1);
    const safe =
      e instanceof UnrecoverableError
        ? message
        : job.kind === "social_publish"
          ? "Publishing failed, and the post may already be live. Check zernio.com before publishing again."
          : isImport
            ? "Import failed while restoring the project. Check the logs and upload the file again."
            : "Export failed while composing files. Check the logs or retry.";
    await deps.db
      .update(exportJobs)
      .set({ status: final ? "failed" : "queued", failureReason: safe, finishedAt: final ? new Date() : null })
      .where(eq(exportJobs.id, id));
    await publish(final ? "failed" : "queued", 0, safe);
    throw e;
  }
}

type OutFile = {
  name: string;
  mime: string;
  width?: number;
  height?: number;
  durationMs?: number;
  /** An archive's images, for a platform target's per-image limits. */
  parts?: { name: string; width: number; height: number; bytes: number }[];
} & ({ data: Uint8Array } | { path: string });

/**
 * The export's pages in reading order, each with its chapter's number: a chosen chapter, a page selection, or the
 * whole project. Always scoped to the job's own project: page ids reach this through job options, i.e. from a request
 * body.
 */
async function pagesFor(deps: WorkerDeps, opts: Opts, projectId: string) {
  return deps.db
    .select({ id: pages.id, chapter: chapters.order })
    .from(pages)
    .innerJoin(chapters, eq(chapters.id, pages.chapterId))
    .where(
      and(
        eq(pages.projectId, projectId),
        opts.pageIds?.length
          ? inArray(pages.id, opts.pageIds)
          : opts.chapterId
            ? eq(pages.chapterId, opts.chapterId)
            : undefined,
      ),
    )
    .orderBy(asc(chapters.order), asc(pages.order));
}

async function buildExport(
  deps: WorkerDeps,
  job: ExportJob,
  opts: Opts,
  project: typeof projects.$inferSelect,
  progress: (p: number) => Promise<void>,
  dir: string,
): Promise<OutFile[]> {
  const base = safeName(project.title);
  const [chapter] = opts.chapterId
    ? await deps.db
        .select({ title: chapters.title, order: chapters.order })
        .from(chapters)
        .where(eq(chapters.id, opts.chapterId))
    : [];
  // Printed on the PDF cover, so it stays the plain title.
  const chapterTitle = opts.chapterId ? (chapter?.title ?? "chapter") : "project";
  // Filenames lead with the number instead: chapter titles repeat across a series, and a downloaded file has to
  // identify itself on disk long after the page that produced it is closed.
  const scope = opts.chapterId
    ? `ch${String(chapter?.order ?? 0).padStart(2, "0")}_${safeName(chapterTitle)}`
    : "project";
  const prefix = `${base}_${scope}`;

  switch (job.kind) {
    case "png_pages":
    case "jpg_pages": {
      const fmt = job.kind === "png_pages" ? "png" : "jpg";
      const ids = await pagesFor(deps, opts, project.id);
      if (!ids.length) throw new UnrecoverableError("No pages to export");
      const zip = ids.length > 1 ? new ZipWriter(join(dir, "pages.zip")) : null;
      for (const [i, { id: pid, chapter: chapterNo }] of ids.entries()) {
        const page = await loadRenderPage(deps.db, deps.assets.storage, pid, project.readingDirection, opts.language);
        const img = await renderPageImage(page, fmt, { scale: opts.scale, quality: opts.jpgQuality });
        // Page numbers restart in every chapter, so an export spanning chapters names each page by both.
        const pageNo = `p${String(page.order).padStart(3, "0")}`;
        const name = opts.chapterId
          ? `${prefix}_${pageNo}.${fmt}`
          : `${prefix}_ch${String(chapterNo).padStart(2, "0")}_${pageNo}.${fmt}`;
        if (!zip) return [{ name, data: img.data, mime: img.mime, width: img.width, height: img.height }];
        await zip.add(name, img.data);
        await progress((i + 1) / ids.length);
      }
      return [{ name: `${prefix}_${fmt}_pages.zip`, path: await zip!.close(), mime: "application/zip" }];
    }
    case "pdf": {
      // Streamed page by page into the file, so a whole-project PDF costs the memory of one page.
      const path = join(dir, "book.pdf");
      const md = opts.pdf.metadata ?? {};
      const pdf = await PdfWriter.create(path, {
        title: md.title || (opts.chapterId ? `${project.title} — ${chapterTitle}` : project.title),
        rtl: (opts.pdf.readingDirection ?? project.readingDirection) === "rtl",
        author: md.author ?? project.settings.author ?? "",
        subject: md.subject ?? project.description,
        keywords: md.keywords?.join(", "),
        language: md.language ?? project.language,
      });
      for await (const p of interiorPages(deps, opts, project, chapterTitle)) {
        await pdf.addPage(p.page);
        await progress((p.index + 1) / p.total);
      }
      await pdf.close();
      return [{ name: `${prefix}.pdf`, path, mime: "application/pdf" }];
    }
    case "print_preflight": {
      const report = await preflight(deps, opts, project, chapterTitle, progress);
      await deps.db
        .update(exportJobs)
        .set({ result: { preflight: report } })
        .where(eq(exportJobs.id, job.id));
      return [
        {
          name: `${prefix}_preflight.json`,
          data: new TextEncoder().encode(JSON.stringify(report, null, 2)),
          mime: "application/json",
        },
      ];
    }
    case "print_cover": {
      const check = await printCoverCheck(deps.db, project, opts, { ...opts.pdf, print: opts.print });
      if (!check) throw new UnrecoverableError("Choose a print size for the cover (not the page's own size)");
      const { layout } = check;
      const block = layout.issues.find((i) => i.severity === "block");
      if (block) throw new UnrecoverableError(block.message);
      const art = check.artAssetId ? await deps.assets.get(check.artAssetId) : null;
      if (!art || art.deletedAt) throw new UnrecoverableError("The cover art is missing from storage");
      const cover = await renderPrintCover(layout, await deps.assets.read(art), opts.pdf.dpi);
      await progress(0.6);
      const path = join(dir, "cover.pdf");
      const pdf = await PdfWriter.create(path, {
        title: `${project.title} — cover`,
        rtl: false,
        author: project.settings.author ?? "",
        language: project.language,
      });
      const [w, h, b] = [layout.widthIn * 72, layout.heightIn * 72, layout.bleedIn * 72];
      const full = { x: 0, y: 0, width: w, height: h };
      await pdf.addPage({
        png: cover.png,
        width: w,
        height: h,
        image: full,
        trimBox: { x: b, y: b, width: w - 2 * b, height: h - 2 * b },
        bleedBox: full,
      });
      await pdf.close();
      const guides = await coverGuides(cover.png, layout);
      const issues = [...layout.issues, ...cover.issues];
      await deps.db
        .update(exportJobs)
        .set({
          result: {
            cover: {
              pageCount: check.pageCount,
              paper: opts.print?.paper ?? "white",
              trimIn: trimSizeIn(opts.pdf.pageSize),
              widthIn: layout.widthIn,
              heightIn: layout.heightIn,
              spineIn: layout.spineIn,
              artDpi: layout.artDpi,
              dpi: opts.pdf.dpi,
              issues,
            },
          },
        })
        .where(eq(exportJobs.id, job.id));
      await progress(1);
      return [
        { name: `${prefix}_cover.pdf`, path, mime: "application/pdf" },
        { name: `${prefix}_cover_guides.png`, data: guides, mime: "image/png" },
      ];
    }
    case "webtoon": {
      const ids = await pagesFor(deps, opts, project.id);
      if (!ids.length) throw new UnrecoverableError("No pages to export");
      const width = opts.webtoon.width ?? project.settings.webtoonWidth;
      const gap = opts.webtoon.gap ?? project.settings.webtoonGap;
      const maxH = opts.webtoon.maxChunkHeight ?? project.settings.webtoonChunkHeight;
      // Panel blocks wait on disk, not in memory: a whole project is thousands of them. Only the chunk being
      // stitched is read back, so memory is bounded by the chunk height rather than by the length of the strip.
      const blocks: (SeamedBlock & { path: string })[] = [];
      for (const [i, { id: pid }] of ids.entries()) {
        const page = await loadRenderPage(deps.db, deps.assets.storage, pid, project.readingDirection, opts.language);
        for (const b of await renderWebtoonBlocks(page, width)) {
          const path = join(dir, `block-${blocks.length}.png`);
          await Bun.write(path, b.data);
          blocks.push({ path, height: b.height, seam: b.seam });
        }
        await progress(((i + 1) / ids.length) * 0.8);
      }
      // Seam-aware: a vertical project authors what happens between panels, so chunking has to respect blends
      // and stacking has to honour them. With no seams this produces the same strip as the old uniform stack.
      const chunks = opts.webtoon.split ? chunkStrip(blocks, maxH, { gap }) : [blocks];
      const zip = chunks.length > 1 ? new ZipWriter(join(dir, "webtoon.zip")) : null;
      const parts: NonNullable<OutFile["parts"]> = [];
      for (const [i, chunk] of chunks.entries()) {
        const loaded = await Promise.all(chunk.map(async (b) => ({ ...b, data: await Bun.file(b.path).bytes() })));
        const strip = await renderStrip(loaded, width, gap);
        const data =
          opts.webtoon.format === "jpg"
            ? new Uint8Array(
                await sharp(strip.data, { limitInputPixels: false })
                  .jpeg({ quality: opts.jpgQuality, mozjpeg: true })
                  .toBuffer(),
              )
            : strip.data;
        const name = `${prefix}_webtoon_${String(i + 1).padStart(2, "0")}.${opts.webtoon.format}`;
        // A platform that refuses taller images gets this one cut into pieces that stack back seamlessly.
        if (opts.webtoon.exactHeight && strip.height > maxH) {
          const out = zip ?? new ZipWriter(join(dir, "webtoon.zip"));
          for (let top = 0, k = 0; top < strip.height; top += maxH, k++) {
            const h = Math.min(maxH, strip.height - top);
            const img = sharp(data, { limitInputPixels: false }).extract({ left: 0, top, width, height: h });
            const piece = new Uint8Array(
              await (opts.webtoon.format === "jpg"
                ? img.jpeg({ quality: opts.jpgQuality, mozjpeg: true })
                : img.png()
              ).toBuffer(),
            );
            const pieceName = name.replace(/\.(\w+)$/, `_${String.fromCharCode(97 + k)}.$1`);
            parts.push({ name: pieceName, width, height: h, bytes: piece.byteLength });
            await out.add(pieceName, piece);
          }
          if (!zip) return [{ name: `${prefix}_webtoon.zip`, path: await out.close(), mime: "application/zip", parts }];
          continue;
        }
        if (!zip)
          return [
            {
              name,
              data,
              mime: opts.webtoon.format === "jpg" ? "image/jpeg" : "image/png",
              width,
              height: strip.height,
            },
          ];
        parts.push({ name, width, height: strip.height, bytes: data.byteLength });
        await zip.add(name, data);
        await progress(0.8 + ((i + 1) / chunks.length) * 0.2);
      }
      await progress(1);
      return [{ name: `${prefix}_webtoon.zip`, path: await zip!.close(), mime: "application/zip", parts }];
    }
    case "narration_audio":
    case "timeline": {
      if (!opts.chapterId) throw new UnrecoverableError("Choose a chapter");
      const rows = await deps.db
        .select({ s: narrationSegments, l: narrationLines, a: audioAssets })
        .from(narrationSegments)
        .innerJoin(narrationLines, eq(narrationLines.id, narrationSegments.narrationLineId))
        .leftJoin(audioAssets, eq(audioAssets.assetId, narrationSegments.activeAudioAssetId))
        .where(
          and(
            eq(narrationLines.chapterId, opts.chapterId),
            eq(narrationLines.language, opts.language || project.language),
          ),
        )
        .orderBy(asc(narrationLines.order), asc(narrationSegments.order));
      const timeline = buildTimeline(
        opts.chapterId,
        rows.map((r) => ({
          panelId: r.l.panelId,
          segmentId: r.s.id,
          audioAssetId: r.a?.assetId ?? null,
          durationMs: r.a?.durationMs ?? null,
          pauseAfterMs: r.s.pauseAfterMs,
          text: r.s.text,
        })),
      );
      const timelineJson = new TextEncoder().encode(JSON.stringify(timeline, null, 2));
      if (job.kind === "timeline")
        return [{ name: `${prefix}_timeline.json`, data: timelineJson, mime: "application/json" }];
      const withAudio = rows.filter((r) => r.a);
      if (!withAudio.length)
        throw new UnrecoverableError("No synthesized narration in this chapter yet. Synthesize segments first.");
      const zip = new ZipWriter(join(dir, "narration.zip"));
      await zip.add("timeline.json", timelineJson);
      const parts: { wav: Uint8Array; pauseAfterMs: number }[] = [];
      for (const [i, r] of withAudio.entries()) {
        const asset = await deps.assets.get(r.a!.assetId);
        if (!asset) continue;
        let wav = await deps.assets.read(asset);
        const info = parseWav(wav);
        if (info.sampleRate !== 24000 || info.channels !== 1 || info.bitsPerSample !== 16)
          wav = await ffmpegConvert(wav, "wav", { tempDir: deps.config.TEMP_ROOT });
        parts.push({ wav, pauseAfterMs: r.s.pauseAfterMs });
        await zip.add(`segments/${String(i + 1).padStart(4, "0")}.wav`, wav);
        await progress(((i + 1) / withAudio.length) * 0.7);
      }
      const joined = concatWav(parts);
      const final =
        opts.audio.format === "wav" && !opts.audio.normalize
          ? joined
          : await ffmpegConvert(joined, opts.audio.format, {
              normalize: opts.audio.normalize,
              tempDir: deps.config.TEMP_ROOT,
            });
      await zip.add(`chapter.${opts.audio.format}`, final);
      const missing = rows.length - withAudio.length;
      if (missing)
        await zip.add(
          "MISSING_SEGMENTS.txt",
          new TextEncoder().encode(`${missing} segment(s) had no synthesized audio and were skipped.\n`),
        );
      await progress(1);
      return [
        {
          name: `${prefix}_narration.${opts.audio.format}`,
          data: final,
          mime: AUDIO_MIME[opts.audio.format],
          durationMs: parseWav(joined).durationMs,
        },
        { name: `${prefix}_narration_package.zip`, path: await zip.close(), mime: "application/zip" },
      ];
    }
    case "project_json": {
      const { doc } = await buildInterchange(deps, project, false);
      return [
        {
          name: `${base}_project.json`,
          data: new TextEncoder().encode(JSON.stringify(doc, null, 2)),
          mime: "application/json",
        },
      ];
    }
    case "video_pages":
    case "video_panels":
    case "video_shorts": {
      const shorts = job.kind === "video_shorts";
      // A hook variant opens a panel cut: its panels and narration, then the intro and the film.
      const hook =
        job.kind === "video_panels" && opts.video?.hookId
          ? project.settings.video?.hooks?.find((h) => h.id === opts.video?.hookId)
          : undefined;
      if (opts.video?.hookId && !hook) throw new Error("That hook variant was removed from the project");
      const aspect = opts.video?.aspect ?? (shorts ? "9:16" : "16:9");
      const v: VideoOptions = {
        height: 1080,
        fps: 30,
        minHoldMs: 2500,
        framing: "width",
        pageHeightRatio: 0.96,
        maxScrollPxPerSec: 60,
        zoom: 0.06,
        breathMs: 150,
        concurrency: deps.config.VIDEO_ENCODE_CONCURRENCY,
        ...opts.video,
        aspect,
        // A vertical or square frame is narrow: a page fills its width rather than 3/5 of it.
        pageWidthRatio: opts.video?.pageWidthRatio ?? (aspect === "16:9" ? 0.6 : 1),
        // A Shorts cut is its picked shots only, up to its chosen length, without the intro and outro cards.
        ...(shorts ? { capMs: (opts.video?.shortsSeconds ?? SHORTS_DEFAULT_MS / 1000) * 1000, cards: false } : {}),
        // Captions in the picture are for Shorts; a long video keeps the .srt sidecar only.
        captions: shorts ? opts.video?.captions : undefined,
        hook: shorts ? opts.video?.hook : undefined,
        hookUserId: job.userId,
        opening: hook ? { text: hook.text, panelIds: hook.panelIds } : undefined,
      };
      const render = job.kind === "video_pages" ? renderPageCutVideo : renderPanelCutVideo;
      // A panel or page selection narrows the film to those; otherwise the chapter, or the whole project.
      const scope = shorts
        ? { panelIds: opts.panelIds ?? [] }
        : opts.pageIds?.length
          ? { pageIds: opts.pageIds }
          : undefined;
      // Renders of the same series (same kind, scope, language and options) supersede each other's cached sections.
      const series = sha256Hex(
        JSON.stringify({
          kind: job.kind,
          chapterId: opts.chapterId,
          pageIds: opts.pageIds ?? null,
          panelIds: opts.panelIds ?? null,
          language: opts.language ?? null,
          video: { ...v, concurrency: undefined },
        }),
      );
      const claim = async (result: Record<string, unknown>) => {
        await deps.db.update(exportJobs).set({ result }).where(eq(exportJobs.id, job.id));
      };
      const out = await render(
        deps,
        project,
        opts.chapterId,
        { ...v, language: opts.language, scope, onSections: (sectionKeys) => claim({ series, sectionKeys }) },
        dir,
        progress,
      );
      await deps.db
        .update(exportJobs)
        .set({
          result: sql`coalesce(${exportJobs.result}, '{}'::jsonb) || ${JSON.stringify({
            sections: out.report.sections,
            // What the film is made of beyond stills: shots playing generated clips, texts on screen, a music bed.
            clipShots: ("panels" in out.report ? out.report.panels : []).filter((p) => p.source === "clip").length,
            onScreenTexts: out.report.onScreenTexts ?? 0,
            music: out.report.music ?? null,
            timingsMs: out.report.timingsMs,
          })}::jsonb`,
        })
        .where(eq(exportJobs.id, job.id));
      await deps.db
        .update(exportJobs)
        .set({ result: sql`${exportJobs.result} - 'sectionKeys'` })
        .where(
          and(
            eq(exportJobs.projectId, job.projectId),
            sql`${exportJobs.id} <> ${job.id}`,
            sql`${exportJobs.result} ->> 'series' = ${series}`,
          ),
        );
      await sweepRenderSections(deps.db, deps.assets, job.projectId);
      deps.logger.info("video export rendered", {
        exportJobId: job.id,
        kind: job.kind,
        ...out.report,
        pages: undefined,
        panels: undefined,
        loudness: undefined,
      });
      await progress(1);
      const cut = shorts
        ? opts.label
          ? safeName(opts.label).toLowerCase()
          : "shorts"
        : job.kind === "video_panels"
          ? "panel-cut"
          : "page-cut";
      const shape = aspect === "16:9" ? "" : `_${aspect.replace(":", "x")}`;
      const variant = hook ? `_hook-${safeName(hook.label).toLowerCase()}` : "";
      const name = `${prefix}_${out.report.language}_${cut}${variant}${shape}_${v.height}p`;
      // The version's own title and thumbnail headline, for its upload.
      if (hook)
        await deps.db
          .update(exportJobs)
          .set({
            result: sql`coalesce(${exportJobs.result}, '{}'::jsonb) || ${JSON.stringify({
              hook: { id: hook.id, label: hook.label, title: hook.title, thumbnailHeadline: hook.thumbnailHeadline },
            })}::jsonb`,
          })
          .where(eq(exportJobs.id, job.id));
      return [
        {
          name: `${name}.mp4`,
          path: out.path,
          mime: "video/mp4",
          width: out.width,
          height: out.height,
          durationMs: out.durationMs,
        },
        { name: `${name}.srt`, data: new TextEncoder().encode(out.srt), mime: "application/x-subrip" },
        ...(await chapterFile(deps, out.chapterStarts, name, project.language)),
        ...captionFile(opts, name),
      ];
    }
    case "carousel":
    case "quote_image": {
      // The picked panels' own artwork, cropped to the image's shape around each panel's focal point.
      const { width, height } = stillSize(opts.still?.aspect ?? "4:5");
      const planned = await planVideoShots(
        deps.db,
        project,
        { panelIds: opts.panelIds ?? [] },
        "panel",
        opts.language || project.language,
      );
      const shots = planned.shots.filter((s) => s.art && s.panel);
      if (!shots.length) throw new UnrecoverableError("None of the picked panels has artwork");
      const name = `${prefix}_${safeName(opts.label || (job.kind === "carousel" ? "carousel" : "quote")).toLowerCase()}_${width}x${height}`;
      if (job.kind === "quote_image") {
        const s = shots[0]!;
        const art = await renderPanelWithEffects(
          await deps.assets.read(s.art!),
          width,
          height,
          s.panel!.imageTransform,
          s.panel!.effects,
          s.panel!.id,
        );
        const lettering = project.settings.lettering?.types;
        const font = lettering?.narration?.font ?? lettering?.normal?.font ?? "DejaVu Sans";
        const png = await renderQuoteImage(art, width, height, opts.still?.text ?? "", project.title, font);
        await progress(1);
        return [{ name: `${name}.png`, data: png, mime: "image/png", width, height }, ...captionFile(opts, name)];
      }
      const zip = new ZipWriter(join(dir, "carousel.zip"));
      const parts: NonNullable<OutFile["parts"]> = [];
      for (const [i, s] of shots.entries()) {
        const png = await renderPanelWithEffects(
          await deps.assets.read(s.art!),
          width,
          height,
          s.panel!.imageTransform,
          s.panel!.effects,
          s.panel!.id,
        );
        const slide = `${name}_${String(i + 1).padStart(2, "0")}.png`;
        parts.push({ name: slide, width, height, bytes: png.byteLength });
        await zip.add(slide, png);
        await progress((i + 1) / shots.length);
      }
      const caption = captionFile(opts, name)[0];
      if (caption) await zip.add(caption.name, caption.data);
      return [{ name: `${name}.zip`, path: await zip.close(), mime: "application/zip", parts }];
    }
    case "youtube_package": {
      // Packs what already exists (exports make no AI calls): the newest finished video of the same scope, with
      // its subtitles and chapter timestamps, the thumbnail and the saved publishing text.
      const yt = project.settings.youtubePackage;
      if (!yt?.titles.length)
        throw new UnrecoverableError("Write the YouTube package first (Exports → YouTube package)");
      const [video] = await deps.db
        .select({ id: exportJobs.id })
        .from(exportJobs)
        .where(
          and(
            eq(exportJobs.projectId, project.id),
            inArray(exportJobs.kind, ["video_pages", "video_panels"]),
            eq(exportJobs.status, "completed"),
            opts.chapterId ? eq(exportJobs.chapterId, opts.chapterId) : isNull(exportJobs.chapterId),
            // The full film only: not a page selection or a first-minutes check render of the same scope.
            sql`coalesce(jsonb_array_length(${exportJobs.options}->'pageIds'), 0) = 0`,
            sql`${exportJobs.options}->'video'->'maxDurationMs' is null`,
          ),
        )
        .orderBy(desc(exportJobs.createdAt))
        .limit(1);
      if (!video)
        throw new UnrecoverableError(
          `Render the ${opts.chapterId ? "chapter's" : "whole project's"} video first; the package reuses the newest one`,
        );
      const files = await deps.db
        .select({ name: exportsTable.fileName, a: assets })
        .from(exportsTable)
        .innerJoin(assets, eq(assets.id, exportsTable.assetId))
        .where(eq(exportsTable.exportJobId, video.id));
      const enc = new TextEncoder();
      const zip = new ZipWriter(join(dir, "youtube.zip"));
      let chaptersText = "";
      for (const [i, f] of files.entries()) {
        if (f.name.endsWith(".mp4"))
          await zip.addStream(`video/${f.name}`, deps.assets.storage.stream(f.a.storageKey), f.a.byteSize);
        else {
          const data = await deps.assets.read(f.a);
          if (f.name.endsWith(".chapters.txt")) chaptersText = new TextDecoder().decode(data).trim();
          await zip.add(`video/${f.name}`, data);
        }
        await progress(((i + 1) / files.length) * 0.8);
      }
      const thumb = project.settings.thumbnail;
      const art = thumb ? await deps.assets.get(thumb.assetId) : null;
      if (thumb && art && !art.deletedAt && art.projectId === project.id) {
        const bytes = await deps.assets.read(art);
        await zip.add("thumbnail.png", await renderThumbnail(bytes, thumb.title, thumb.subtitle, thumb.side));
        // Every headline on the same art, to compare or to upload to YouTube's Test & compare (three at a time):
        // the headline is composited, so the variants cost no images.
        for (const [i, h] of yt.thumbnailHeadlines.entries()) {
          // Named by number, plus the headline where it has letters a file name keeps (thumbnail-headlines.txt has
          // them all, in the same order).
          const slug = h
            .replace(/[^\w\- ]+/g, "")
            .trim()
            .replace(/\s+/g, "_")
            .toLowerCase()
            .slice(0, 40);
          await zip.add(
            `thumbnails/${i + 1}${slug ? `-${slug}` : ""}.png`,
            await renderThumbnail(bytes, h, thumb.subtitle, thumb.side),
          );
        }
      }
      const description = chaptersText ? `${yt.description.trim()}\n\n${chaptersText}` : yt.description.trim();
      await zip.add("description.txt", enc.encode(`${description}\n`));
      await zip.add("titles.txt", enc.encode(`${yt.titles.join("\n")}\n`));
      await zip.add("tags.txt", enc.encode(`${yt.tags.join(", ")}\n`));
      if (yt.pinnedComment.trim()) await zip.add("pinned-comment.txt", enc.encode(`${yt.pinnedComment.trim()}\n`));
      if (yt.thumbnailHeadlines.length)
        await zip.add("thumbnail-headlines.txt", enc.encode(`${yt.thumbnailHeadlines.join("\n")}\n`));
      await progress(1);
      return [{ name: `${prefix}_youtube.zip`, path: await zip.close(), mime: "application/zip" }];
    }
    case "project_import":
    case "social_publish":
      throw new UnrecoverableError("Imports and publishing make no files");
    case "agent_package": {
      const pkg = await buildAgentPackage(deps, project, opts.chapterId, progress, {
        scale: opts.scale,
        language: opts.language,
        dir,
      });
      await progress(1);
      return [{ name: pkg.name, path: pkg.path, mime: "application/zip" }];
    }
    case "psd_pages":
    case "layered_package": {
      const ids = await pagesFor(deps, opts, project.id);
      if (!ids.length) throw new UnrecoverableError("No pages to export");
      const psd = job.kind === "psd_pages";
      const zip = !psd || ids.length > 1 ? new ZipWriter(join(dir, "layers.zip")) : null;
      const pagesOut: Record<string, unknown>[] = [];
      for (const [i, { id: pid, chapter: chapterNo }] of ids.entries()) {
        const page = await loadRenderPage(deps.db, deps.assets.storage, pid, project.readingDirection, opts.language);
        const l = await pageLayers(page, opts.scale, await panelGuides(deps, page));
        // Page numbers restart in every chapter, so a whole-project export names each page by both.
        const pageNo = `p${String(page.order).padStart(3, "0")}`;
        const stem = opts.chapterId ? pageNo : `ch${String(chapterNo).padStart(2, "0")}_${pageNo}`;
        if (psd) {
          const data = writePsd({
            width: l.width,
            height: l.height,
            dpi: opts.pdf.dpi,
            layers: psdTree(l, project.language),
            composite: await rgbPixels(l.composite),
          });
          const name = `${prefix}_${stem}.psd`;
          if (!zip) return [{ name, data, mime: PSD_MIME, width: l.width, height: l.height }];
          await zip.add(name, data);
        } else pagesOut.push(await addLayeredPage(zip!, stem, l, chapterNo, page.order));
        await progress((i + 1) / ids.length);
      }
      if (!psd) {
        const manifest = {
          format: "openmanga-layers",
          version: 1,
          project: project.title,
          readingDirection: project.readingDirection,
          scale: opts.scale,
          pages: pagesOut,
        };
        await zip!.add("manifest.json", new TextEncoder().encode(JSON.stringify(manifest, null, 2)));
      }
      return [{ name: `${prefix}_${psd ? "psd" : "layers"}.zip`, path: await zip!.close(), mime: "application/zip" }];
    }
    case "cbz":
    case "epub": {
      const ids = await pagesFor(deps, opts, project.id);
      if (!ids.length) throw new UnrecoverableError("No pages to export");
      const meta: BookMeta = {
        id: job.id,
        title: opts.chapterId ? `${project.title} — ${chapterTitle}` : project.title,
        series: project.title,
        number: opts.chapterId ? chapter?.order : undefined,
        author: project.settings.author ?? "",
        summary: project.description,
        language: project.language,
        rtl: project.readingDirection === "rtl",
        blackAndWhite: project.colorMode !== "full_color",
      };
      let cover: BookImage | undefined;
      if (job.kind === "epub" && project.coverAssetId) {
        const art = await deps.assets.get(project.coverAssetId);
        if (art) {
          const png = await renderCover(
            await deps.assets.read(art),
            project.title,
            opts.chapterId ? chapterTitle : "",
            meta.author,
          );
          const jpg = await sharp(png)
            .jpeg({ quality: opts.jpgQuality, mozjpeg: true })
            .toBuffer({ resolveWithObject: true });
          cover = {
            data: new Uint8Array(jpg.data),
            width: jpg.info.width,
            height: jpg.info.height,
            alt: `Cover: ${meta.title}`,
          };
        }
      }
      // Each page goes into the archive as it is composed; only its size is kept for the EPUB package files.
      // An EPUB describes each page for screen readers: its panels' alt text in reading order.
      const alts =
        job.kind === "epub"
          ? await altTextFor(
              deps.db,
              ids.map((x) => x.id),
            )
          : new Map();
      async function* rendered() {
        for (const [i, { id: pid }] of ids.entries()) {
          const page = await loadRenderPage(deps.db, deps.assets.storage, pid, project.readingDirection, opts.language);
          const img = await renderPageImage(page, "jpg", { scale: opts.scale, quality: opts.jpgQuality });
          yield { ...img, alt: alts.get(pid)?.alt };
          await progress(((i + 1) / ids.length) * 0.95);
        }
      }
      const ext = job.kind === "cbz" ? "cbz" : "epub";
      const path = await writeBook(job.kind, join(dir, `book.${ext}`), meta, rendered(), cover);
      return [
        {
          name: `${prefix}.${ext}`,
          path,
          mime: job.kind === "cbz" ? "application/vnd.comicbook+zip" : "application/epub+zip",
        },
      ];
    }
    case "zip_package": {
      const zip = new ZipWriter(join(dir, "package.zip"));
      const { doc } = await buildInterchange(deps, project, opts.includeAssets, progress, zip);
      const chaptersRows = await deps.db
        .select()
        .from(chapters)
        .where(eq(chapters.projectId, project.id))
        .orderBy(asc(chapters.order));
      let n = 0;
      const pageRows = await deps.db
        .select({ id: pages.id, chapterId: pages.chapterId, order: pages.order })
        .from(pages)
        .where(eq(pages.projectId, project.id));
      for (const ch of chaptersRows) {
        for (const pg of pageRows.filter((p) => p.chapterId === ch.id).sort((a, b) => a.order - b.order)) {
          const page = await loadRenderPage(
            deps.db,
            deps.assets.storage,
            pg.id,
            project.readingDirection,
            opts.language,
          );
          const img = await renderPageImage(page, "png", { scale: 0.75 });
          await zip.add(
            `pages/${String(ch.order).padStart(2, "0")}_${safeName(ch.title)}/p${String(pg.order).padStart(3, "0")}.png`,
            img.data,
          );
          n++;
          await progress(0.5 + (n / Math.max(1, pageRows.length)) * 0.5);
        }
      }
      await zip.add("project.json", new TextEncoder().encode(JSON.stringify(doc, null, 2)));
      return [{ name: `${base}_package.zip`, path: await zip.close(), mime: "application/zip" }];
    }
  }
}

const PSD_MIME = "application/vnd.adobe.photoshop";

/** Each panel's layout guide image (the pose sketch a panel was drawn from), by panel id. */
async function panelGuides(deps: WorkerDeps, page: RenderPage) {
  const out = new Map<string, Uint8Array>();
  const rows = page.panels.length
    ? await deps.db
        .select({ id: panels.id, guide: panels.guide })
        .from(panels)
        .where(
          inArray(
            panels.id,
            page.panels.map((p) => p.id),
          ),
        )
    : [];
  for (const r of rows) {
    const asset = r.guide ? await deps.assets.get(r.guide.assetId) : null;
    if (asset && !asset.deletedAt) out.set(r.id, await deps.assets.read(asset));
  }
  return out;
}

/**
 * One page of the separated-layers archive under `stem/`: the lettered page, the page without lettering, the
 * lettering as one vector SVG, and every layer as its own transparent PNG. Returns the page's manifest entry, whose
 * `layers` run bottom to top (`z`) with each file's placement on the page in pixels.
 */
async function addLayeredPage(
  zip: ZipWriter,
  stem: string,
  l: Awaited<ReturnType<typeof pageLayers>>,
  chapter: number,
  order: number,
) {
  await zip.add(`${stem}/page.png`, l.composite);
  await zip.add(`${stem}/text-free.png`, l.textFree);
  await zip.add(`${stem}/lettering.svg`, new TextEncoder().encode(l.letteringSvg));
  const layers: Record<string, unknown>[] = [];
  const place = async (file: string, r: Raster, entry: Record<string, unknown>) => {
    await zip.add(`${stem}/${file}`, await rasterPng(r));
    layers.push({
      z: layers.length,
      ...entry,
      file: `${stem}/${file}`,
      x: r.left,
      y: r.top,
      width: r.width,
      height: r.height,
    });
  };
  for (const p of l.panels) {
    const n = String(p.number).padStart(2, "0");
    if (p.guide) await place(`guides/panel-${n}.png`, p.guide, { kind: "guide", panel: p.number, hidden: true });
    if (p.art) await place(`art/panel-${n}.png`, p.art, { kind: "art", panel: p.number });
    if (p.frame) await place(`frames/panel-${n}.png`, p.frame, { kind: "frame", panel: p.number });
  }
  for (const [i, t] of l.lettering.entries())
    if (t.raster)
      await place(`lettering/${String(i + 1).padStart(2, "0")}-${t.kind}.png`, t.raster, {
        kind: t.kind,
        text: t.text,
        svgId: `${t.kind}-${t.id}`,
      });
  return {
    folder: stem,
    chapter,
    page: order,
    width: l.width,
    height: l.height,
    composite: `${stem}/page.png`,
    textFree: `${stem}/text-free.png`,
    lettering: `${stem}/lettering.svg`,
    layers,
  };
}

/** "0:00 Chapter 1: …" lines for a video description, when the film spans more than one chapter. */
/** The social title and caption chosen for a repurposed item, as a text file next to it. */
function captionFile(opts: Opts, name: string) {
  const s = opts.social;
  if (!s?.title && !s?.caption) return [];
  const text = [s.title, s.caption].filter(Boolean).join("\n\n");
  return [{ name: `${name}_caption.txt`, data: new TextEncoder().encode(`${text}\n`), mime: "text/plain" }];
}

async function chapterFile(
  deps: WorkerDeps,
  starts: { chapterId: string; startMs: number }[],
  name: string,
  language: string | null = null,
) {
  if (starts.length < 2) return [];
  const rows = await deps.db
    .select({ id: chapters.id, order: chapters.order, title: chapters.title })
    .from(chapters)
    .where(
      inArray(
        chapters.id,
        starts.map((s) => s.chapterId),
      ),
    );
  const text = youtubeChapters(
    starts.map((s) => {
      const ch = rows.find((r) => r.id === s.chapterId);
      return {
        startMs: s.startMs,
        // A chapter id with no row left (deleted while the job ran) gets the bare word, as it always did.
        title: ch
          ? exportChapterTitle(ch.order, ch.title, language)
          : exportLabel("chapter", language).replace(" {n}", ""),
      };
    }),
  );
  return text
    ? [{ name: `${name}.chapters.txt`, data: new TextEncoder().encode(`${text}\n`), mime: "text/plain" }]
    : [];
}

/**
 * The PDF interior one page at a time, placed for the export's print size: the cover (not on a KDP interior, whose
 * cover is a file of its own), the contents page, blank versos before chapters that would open on one, and the
 * lettered pages. The PDF export writes these; the preflight measures the same pages.
 */
