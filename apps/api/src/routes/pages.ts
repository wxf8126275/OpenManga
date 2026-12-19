import {
  and,
  asc,
  assets,
  chapters,
  characters,
  desc,
  dialogueLines,
  eq,
  generationJobs,
  inArray,
  isNull,
  narrationLines,
  pages,
  panelSpecs,
  panels,
  soundEffects,
  sql,
} from "@openmanga/db";
import { clampFrame } from "@openmanga/domain";
import { Bubble, EdgeStyle, Frame, ImageTransform, type PanelSpec, SfxStyle } from "@openmanga/schemas";
import { recordAudit } from "@openmanga/services";
import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../context.ts";
import { entityAccess, projectAccess } from "../lib/access.ts";
import { badRequest, body, conflict, notFound, query, user, uuidParam } from "../lib/http.ts";
import { fitPanels, layoutFrames } from "../lib/layouts.ts";
import { doc } from "../lib/openapi.ts";
import { checkRefs, emptySpec, loadPageProject, lockPage, reopens } from "../lib/page-access.ts";
import { letteringRoutes } from "./lettering.ts";
import { panelEditingRoutes } from "./panel-editing.ts";
import { panelGenerationRoutes } from "./panel-generation.ts";

export const pageRoutes = new Hono<AppEnv>();

export const CreatePage = z.object({
  layoutTemplate: z.string().max(64).default("four-grid"),
  sceneId: z.string().uuid().nullable().default(null),
  afterPageId: z.string().uuid().optional(),
});
doc({
  method: "POST",
  path: "/api/chapters/:id/pages",
  summary: "Add a page with a deterministic layout template",
  tag: "pages",
  body: CreatePage,
});
pageRoutes.post("/chapters/:id/pages", async (c) => {
  const chapterId = uuidParam(c, "id");
  const project = await entityAccess(c, "chapter", chapterId, "write");
  const input = await body(c, CreatePage);
  await checkRefs(c.get("deps").db, { projectId: project.id }, { sceneId: input.sceneId });
  const layoutFramesNew = layoutFrames(input.layoutTemplate, project, user(c), project.readingDirection);
  if (!layoutFramesNew) throw badRequest("Unknown layout template");
  const { db } = c.get("deps");
  const s = project.settings;
  const page = await db.transaction(async (tx) => {
    const existing = await tx.select().from(pages).where(eq(pages.chapterId, chapterId)).orderBy(asc(pages.order));
    const after = input.afterPageId ? existing.find((p) => p.id === input.afterPageId) : existing.at(-1);
    // Not a page of this chapter: inserting it first instead would be a silent guess.
    if (input.afterPageId && !after) throw notFound("Page to insert after");
    const order = (after?.order ?? 0) + 1;
    await tx
      .update(pages)
      .set({ order: sql`${pages.order} + 1` })
      .where(and(eq(pages.chapterId, chapterId), sql`${pages.order} >= ${order}`));
    const [pg] = await tx
      .insert(pages)
      .values({
        projectId: project.id,
        chapterId,
        sceneId: input.sceneId,
        order,
        layoutTemplate: input.layoutTemplate,
        width: s.pageWidth,
        height: s.pageHeight,
      })
      .returning();
    for (const [i, frame] of layoutFramesNew.entries()) {
      const [pn] = await tx
        .insert(panels)
        .values({ projectId: project.id, pageId: pg!.id, sceneId: input.sceneId, order: i + 1, frame })
        .returning();
      await tx.insert(panelSpecs).values({ panelId: pn!.id, versionNumber: 1, spec: emptySpec(), source: "user" });
    }
    return pg!;
  });
  return c.json({ page }, 201);
});

doc({
  method: "GET",
  path: "/api/pages/:id",
  summary: "Page editor document: panels, specs, bubbles, SFX, narration boxes",
  tag: "pages",
});
pageRoutes.get("/pages/:id", async (c) => {
  const { page, project } = await loadPageProject(c, uuidParam(c, "id"), "read");
  const { db } = c.get("deps");
  const pns = await db.select().from(panels).where(eq(panels.pageId, page.id)).orderBy(asc(panels.order));
  const ids = pns.map((p) => p.id);
  const specs = ids.length
    ? await db.execute<{ panel_id: string; spec: PanelSpec; version_number: number }>(
        sql`select distinct on (panel_id) panel_id, spec, version_number from panel_specs where panel_id in (${sql.join(
          ids.map((i) => sql`${i}`),
          sql`, `,
        )}) order by panel_id, version_number desc`,
      )
    : [];
  const artIds = pns.map((p) => p.activeArtworkAssetId).filter((x): x is string => Boolean(x));
  const arts = artIds.length
    ? await db
        .select({ id: assets.id, width: assets.width, height: assets.height, createdAt: assets.createdAt })
        .from(assets)
        .where(inArray(assets.id, artIds))
    : [];
  const dialogue = await db
    .select()
    .from(dialogueLines)
    .where(eq(dialogueLines.pageId, page.id))
    .orderBy(asc(dialogueLines.order));
  const sfx = await db.select().from(soundEffects).where(eq(soundEffects.pageId, page.id));
  const narration = await db
    .select()
    .from(narrationLines)
    .where(eq(narrationLines.pageId, page.id))
    .orderBy(asc(narrationLines.order));
  const activeJobs = ids.length
    ? await db
        .select({
          id: generationJobs.id,
          targetId: generationJobs.targetId,
          status: generationJobs.status,
          kind: generationJobs.kind,
          failureReason: generationJobs.failureReason,
        })
        .from(generationJobs)
        .where(
          and(
            inArray(generationJobs.targetId, ids),
            inArray(generationJobs.status, ["queued", "processing", "cancel_requested", "failed"]),
          ),
        )
        .orderBy(desc(generationJobs.createdAt))
    : [];
  const siblings = await db
    .select({ id: pages.id, order: pages.order })
    .from(pages)
    .where(eq(pages.chapterId, page.chapterId))
    .orderBy(asc(pages.order));
  const [chapter] = await db
    .select({ id: chapters.id, title: chapters.title, order: chapters.order })
    .from(chapters)
    .where(eq(chapters.id, page.chapterId));
  const cast = await db
    .select({ id: characters.id, name: characters.name, currentVersionId: characters.currentVersionId })
    .from(characters)
    .where(and(eq(characters.projectId, project.id), isNull(characters.deletedAt)));
  return c.json({
    page,
    chapter,
    siblings,
    readingDirection: page.readingDirection ?? project.readingDirection,
    panels: pns.map((p) => ({
      ...p,
      spec: [...specs].find((s) => s.panel_id === p.id)?.spec ?? null,
      specVersion: [...specs].find((s) => s.panel_id === p.id)?.version_number ?? 0,
      artwork: arts.find((a) => a.id === p.activeArtworkAssetId) ?? null,
      latestJob: activeJobs.find((j) => j.targetId === p.id) ?? null,
    })),
    dialogue,
    sfx,
    narration,
    cast,
  });
});

export const PatchPage = z.object({
  purpose: z.string().max(2000).optional(),
  pacing: z.string().max(500).optional(),
  visualEmphasis: z.string().max(2000).optional(),
  pageTurnHook: z.string().max(2000).optional(),
  width: z.number().int().min(256).max(8000).optional(),
  height: z.number().int().min(256).max(20000).optional(),
  readingDirection: z.enum(["ltr", "rtl", "vertical"]).nullable().optional(),
  status: z.enum(["draft", "approved", "locked", "superseded"]).optional(),
  sceneId: z.string().uuid().nullable().optional(),
  order: z.number().int().min(1).optional(),
  /** This page's decorative edge; null goes back to the project's. */
  edge: EdgeStyle.nullable().optional(),
});
doc({
  method: "PATCH",
  path: "/api/pages/:id",
  summary: "Edit page plan / approve page",
  tag: "pages",
  body: PatchPage,
});
pageRoutes.patch("/pages/:id", async (c) => {
  const { page } = await loadPageProject(c, uuidParam(c, "id"), "write");
  const input = await body(c, PatchPage);
  await checkRefs(c.get("deps").db, { projectId: page.projectId }, { sceneId: input.sceneId });
  if (page.status === "locked" && input.status !== "superseded" && Object.keys(input).some((k) => k !== "status"))
    throw conflict("Page is locked");
  if (reopens(page.status, input.status)) await projectAccess(c, page.projectId, "manage");
  const { db } = c.get("deps");
  const row = await db.transaction(async (tx) => {
    if (input.order && input.order !== page.order) {
      const all = await tx.select().from(pages).where(eq(pages.chapterId, page.chapterId)).orderBy(asc(pages.order));
      const without = all.filter((p) => p.id !== page.id);
      without.splice(Math.min(input.order - 1, without.length), 0, page);
      for (const [i, p] of without.entries())
        await tx
          .update(pages)
          .set({ order: i + 1 })
          .where(eq(pages.id, p.id));
    }
    const { order: _o, ...rest } = input;
    const [r] = await tx.update(pages).set(rest).where(eq(pages.id, page.id)).returning();
    return r;
  });
  return c.json({ page: row });
});

doc({ method: "DELETE", path: "/api/pages/:id", summary: "Delete page", tag: "pages" });
pageRoutes.delete("/pages/:id", async (c) => {
  const { page, project } = await loadPageProject(c, uuidParam(c, "id"), "write");
  const { db } = c.get("deps");
  await db.transaction(async (tx) => {
    await tx.delete(pages).where(eq(pages.id, page.id));
    const rest = await tx.select().from(pages).where(eq(pages.chapterId, page.chapterId)).orderBy(asc(pages.order));
    for (const [i, p] of rest.entries())
      await tx
        .update(pages)
        .set({ order: i + 1 })
        .where(eq(pages.id, p.id));
  });
  await recordAudit(db, {
    userId: user(c).id,
    projectId: project.id,
    action: "page.delete",
    targetId: page.id,
    requestId: c.get("requestId"),
  });
  return c.json({ ok: true });
});

const SwapLayout = z.object({ layoutTemplate: z.string().max(64) });
doc({
  method: "POST",
  path: "/api/pages/:id/layout",
  summary:
    "Swap the page's layout (keeps panels, adds empty ones if the layout has more frames): a built-in template key, or `custom:<id>` for a saved layout (the project's or yours)",
  tag: "pages",
  body: SwapLayout,
});
pageRoutes.post("/pages/:id/layout", async (c) => {
  const { page, project } = await loadPageProject(c, uuidParam(c, "id"), "write");
  const { layoutTemplate } = await body(c, SwapLayout);
  const dir = page.readingDirection ?? project.readingDirection;
  const frames = layoutFrames(layoutTemplate, project, user(c), dir);
  if (!frames) throw badRequest("Unknown layout template");
  const { db } = c.get("deps");
  await db.transaction(async (tx) => {
    await lockPage(tx, page.id);
    const pns = await tx.select().from(panels).where(eq(panels.pageId, page.id)).orderBy(asc(panels.order));
    const { fitted, extra } = fitPanels(pns.length, frames, project.settings.pageMargin);
    for (const [i, p] of pns.entries()) await tx.update(panels).set({ frame: fitted[i]! }).where(eq(panels.id, p.id));
    for (const [j, frame] of extra.entries()) {
      const [pn] = await tx
        .insert(panels)
        .values({ projectId: project.id, pageId: page.id, sceneId: page.sceneId, order: pns.length + j + 1, frame })
        .returning();
      await tx.insert(panelSpecs).values({ panelId: pn!.id, versionNumber: 1, spec: emptySpec(), source: "user" });
    }
    await tx.update(pages).set({ layoutTemplate }).where(eq(pages.id, page.id));
  });
  return c.json({ ok: true });
});

export const DocumentPatch = z.object({
  panels: z
    .array(
      z.object({
        id: z.string().uuid(),
        frame: Frame.optional(),
        imageTransform: ImageTransform.optional(),
        order: z.number().int().min(1).optional(),
      }),
    )
    .max(50)
    .default([]),
  dialogue: z
    .array(
      z.object({
        id: z.string().uuid(),
        bubble: Bubble.optional(),
        text: z.string().max(2000).optional(),
        panelId: z.string().uuid().nullable().optional(),
      }),
    )
    .max(200)
    .default([]),
  sfx: z
    .array(z.object({ id: z.string().uuid(), style: SfxStyle.optional(), text: z.string().max(100).optional() }))
    .max(200)
    .default([]),
  narration: z
    .array(
      z.object({ id: z.string().uuid(), box: Bubble.nullable().optional(), text: z.string().max(5000).optional() }),
    )
    .max(200)
    .default([]),
});
doc({
  method: "PATCH",
  path: "/api/pages/:id/document",
  summary: "Persist editor changes (drag/resize/reorder/text commit) atomically",
  tag: "pages",
  body: DocumentPatch,
});
pageRoutes.patch("/pages/:id/document", async (c) => {
  const { page } = await loadPageProject(c, uuidParam(c, "id"), "write");
  if (page.status === "locked") throw conflict("Page is locked");
  const input = await body(c, DocumentPatch);
  const { db } = c.get("deps");
  await db.transaction(async (tx) => {
    if (input.panels.some((p) => p.order)) await lockPage(tx, page.id);
    for (const p of input.panels) {
      const set: Partial<typeof panels.$inferInsert> = {};
      if (p.frame) set.frame = clampFrame(p.frame);
      if (p.imageTransform) set.imageTransform = p.imageTransform;
      if (p.order) set.order = p.order;
      if (Object.keys(set).length)
        await tx
          .update(panels)
          .set(set)
          .where(and(eq(panels.id, p.id), eq(panels.pageId, page.id)));
    }
    for (const d of input.dialogue) {
      const set: Partial<typeof dialogueLines.$inferInsert> = {};
      if (d.bubble) set.bubble = d.bubble;
      if (d.text !== undefined) set.text = d.text;
      if (d.panelId !== undefined) {
        await checkRefs(tx, { projectId: page.projectId, pageId: page.id }, { panelId: d.panelId });
        set.panelId = d.panelId;
      }
      if (Object.keys(set).length)
        await tx
          .update(dialogueLines)
          .set(set)
          .where(and(eq(dialogueLines.id, d.id), eq(dialogueLines.pageId, page.id)));
    }
    for (const s of input.sfx) {
      const set: Partial<typeof soundEffects.$inferInsert> = {};
      if (s.style) set.style = s.style;
      if (s.text !== undefined) set.text = s.text;
      if (Object.keys(set).length)
        await tx
          .update(soundEffects)
          .set(set)
          .where(and(eq(soundEffects.id, s.id), eq(soundEffects.pageId, page.id)));
    }
    for (const n of input.narration) {
      const set: Partial<typeof narrationLines.$inferInsert> = {};
      if (n.box !== undefined) set.box = n.box;
      if (n.text !== undefined) set.text = n.text;
      if (Object.keys(set).length)
        await tx
          .update(narrationLines)
          .set(set)
          .where(and(eq(narrationLines.id, n.id), eq(narrationLines.pageId, page.id)));
    }
    await tx.update(pages).set({ updatedAt: new Date() }).where(eq(pages.id, page.id));
  });
  return c.json({ ok: true });
});

const StripQuery = z.object({ width: z.coerce.number().int().min(320).max(1600).default(800) });
doc({
  method: "GET",
  path: "/api/chapters/:id/strip",
  summary: "A chapter as one vertical strip: each page's block height and the seam that precedes it",
  tag: "pages",
  query: StripQuery,
});
pageRoutes.get("/chapters/:id/strip", async (c) => {
  const chapterId = uuidParam(c, "id");
  const project = await entityAccess(c, "chapter", chapterId, "read");
  const { width } = query(c, StripQuery);
  const { db } = c.get("deps");
  const rows = await db
    .select({ page: pages, panel: panels })
    .from(pages)
    .leftJoin(panels, eq(panels.pageId, pages.id))
    .where(eq(pages.chapterId, chapterId))
    .orderBy(asc(pages.order), asc(panels.order));
  // One block per page: a vertical project plans one panel per page, and the page renderer already composes that
  // panel with its lettering, so the reader can stack the same images the export stitches.
  const seen = new Set<string>();
  const blocks = [];
  for (const { page, panel } of rows) {
    if (seen.has(page.id)) continue;
    seen.add(page.id);
    blocks.push({
      pageId: page.id,
      order: page.order,
      panelId: panel?.id ?? null,
      height: Math.max(1, Math.round((page.height * width) / page.width)),
      hasArt: Boolean(panel?.activeArtworkAssetId),
      seam: panel?.seam ?? null,
      updatedAt: page.updatedAt,
    });
  }
  return c.json({
    width,
    gap: project.settings.webtoonGap,
    background: "#ffffff",
    format: project.settings.format,
    blocks,
  });
});

pageRoutes.route("/", panelEditingRoutes);
pageRoutes.route("/", panelGenerationRoutes);
pageRoutes.route("/", letteringRoutes);

export { ApplyLettering, ClearLettering, NewDialogue, NewSfx, PatchDialogue } from "./lettering.ts";
export { AddPanel, PatchPanel, SetOutfit } from "./panel-editing.ts";
export { EditInput, GenerateInput } from "./panel-generation.ts";
