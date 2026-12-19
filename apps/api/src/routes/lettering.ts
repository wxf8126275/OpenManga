import {
  and,
  asc,
  assets,
  characters,
  desc,
  dialogueLines,
  eq,
  inArray,
  narrationLines,
  pages,
  panelSpecs,
  panels,
  soundEffects,
  sql,
} from "@openmanga/db";
import {
  applySfxDefaults,
  applyTypeStyle,
  defaultTailTarget,
  draftBubble,
  type FaceBox,
  faceAvoidZone,
  facesOnPage,
  placeBubble,
  refitBubble,
  resolveLettering,
  tailTowardFace,
} from "@openmanga/domain";
import { computeCrop } from "@openmanga/image-utils";
import { asPatch, Bubble, SfxStyle } from "@openmanga/schemas";
import { letterPanel, recordAudit } from "@openmanga/services";
import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../context.ts";
import { projectAccess } from "../lib/access.ts";
import { body, conflict, notFound, user, uuidParam } from "../lib/http.ts";
import { doc } from "../lib/openapi.ts";
import { assertPageOpen, checkRefs, loadPageProject } from "../lib/page-access.ts";

export const letteringRoutes = new Hono<AppEnv>();

// ---------------------------------------------------------------- dialogue & sfx

export const NewDialogue = z.object({
  panelId: z.string().uuid().nullable().default(null),
  characterId: z.string().uuid().nullable().default(null),
  text: z.string().trim().min(1).max(2000),
  bubble: Bubble.optional(),
  type: z.enum(["normal", "thought", "shout", "whisper", "narration", "system"]).default("normal"),
});
doc({
  method: "POST",
  path: "/api/pages/:id/dialogue",
  summary: "Add a speech bubble (auto-placed if no geometry given). Zero image calls.",
  tag: "lettering",
  body: NewDialogue,
});
letteringRoutes.post("/pages/:id/dialogue", async (c) => {
  const { page, project } = await loadPageProject(c, uuidParam(c, "id"), "write");
  if (page.status === "locked") throw conflict("Page is locked");
  const input = await body(c, NewDialogue);
  const { db } = c.get("deps");
  await checkRefs(db, { projectId: project.id, pageId: page.id }, input);
  let bubble = input.bubble;
  if (!bubble) {
    const [pn] = input.panelId
      ? await db
          .select()
          .from(panels)
          .where(and(eq(panels.id, input.panelId), eq(panels.pageId, page.id)))
      : [];
    const frame = pn?.frame ?? { x: 0.05, y: 0.05, width: 0.9, height: 0.9 };
    const [latestSpec] =
      pn && input.characterId
        ? await db
            .select({ spec: panelSpecs.spec })
            .from(panelSpecs)
            .where(eq(panelSpecs.panelId, pn.id))
            .orderBy(desc(panelSpecs.versionNumber))
            .limit(1)
        : [];
    const speakerPosition = latestSpec?.spec.characters.find((ch) => ch.characterId === input.characterId)?.position;
    const existing = await db
      .select({ b: dialogueLines.bubble })
      .from(dialogueLines)
      .where(eq(dialogueLines.pageId, page.id));
    const draft = draftBubble(
      input.text,
      input.type,
      resolveLettering(project.settings),
      page.width,
      page.height,
      frame.width,
    );
    const rect = placeBubble({
      panel: frame,
      text: input.text,
      fontSize: draft.bubble.fontSize,
      pageW: page.width,
      pageH: page.height,
      avoid: [...faceAvoidZone(frame, pn?.shotType ?? "medium"), ...existing.map((e) => e.b)],
      readingDirection: page.readingDirection ?? project.readingDirection,
      size: draft.size,
    });
    bubble = Bubble.parse({
      ...draft.bubble,
      ...rect,
      tailTarget: defaultTailTarget(rect, frame, speakerPosition),
      tail: input.type !== "narration" && input.type !== "system",
    });
  }
  const [max] = await db
    .select({ n: sql<number>`coalesce(max(${dialogueLines.order}),-1)::int` })
    .from(dialogueLines)
    .where(eq(dialogueLines.pageId, page.id));
  const [row] = await db
    .insert(dialogueLines)
    .values({
      projectId: project.id,
      pageId: page.id,
      panelId: input.panelId,
      characterId: input.characterId,
      order: (max?.n ?? -1) + 1,
      text: input.text,
      bubble,
    })
    .returning();
  return c.json({ dialogue: row }, 201);
});

doc({
  method: "POST",
  path: "/api/pages/:id/letter-from-plan",
  summary:
    "Letter a page from its chapter plan: place the dialogue and SFX the plan kept for each panel. Zero image calls.",
  tag: "lettering",
});
letteringRoutes.post("/pages/:id/letter-from-plan", async (c) => {
  const { project, page } = await loadPageProject(c, uuidParam(c, "id"), "write");
  const { db } = c.get("deps");
  const lettering = resolveLettering(project.settings);
  const result = await db.transaction(async (tx) => {
    const pns = await tx.select().from(panels).where(eq(panels.pageId, page.id)).orderBy(asc(panels.order));
    const existing = await tx.select().from(dialogueLines).where(eq(dialogueLines.pageId, page.id));
    const captions = await tx
      .select({ box: narrationLines.box })
      .from(narrationLines)
      .where(and(eq(narrationLines.pageId, page.id), eq(narrationLines.showOnPage, true)));
    // New bubbles keep clear of what is already lettered on the page.
    const placed = [...existing.map((d) => d.bubble), ...captions.flatMap((n) => (n.box ? [n.box] : []))].map((b) => ({
      x: b.x,
      y: b.y,
      width: b.width,
      height: b.height,
    }));
    let lines = 0;
    let sfx = 0;
    for (const p of pns) {
      if (!p.plannedLettering || p.approvalStatus === "locked") continue;
      const [spec] = await tx
        .select({ spec: panelSpecs.spec })
        .from(panelSpecs)
        .where(eq(panelSpecs.panelId, p.id))
        .orderBy(desc(panelSpecs.versionNumber))
        .limit(1);
      const r = await letterPanel(tx, {
        projectId: project.id,
        page,
        panel: p,
        lettering,
        readingDirection: page.readingDirection ?? project.readingDirection,
        planned: p.plannedLettering,
        positions: new Map((spec?.spec.characters ?? []).map((x) => [x.characterId, x.position])),
        negativeSpace: spec?.spec.negativeSpace?.area,
        placed,
        firstOrder: existing.filter((d) => d.panelId === p.id).length,
      });
      await tx.update(panels).set({ plannedLettering: null }).where(eq(panels.id, p.id));
      lines += r.dialogueIds.length;
      sfx += r.sfxIds.length;
    }
    return { lines, sfx };
  });
  return c.json(result);
});

export const PatchDialogue = z.object({
  text: z.string().max(2000).optional(),
  bubble: Bubble.optional(),
  characterId: z.string().uuid().nullable().optional(),
  panelId: z.string().uuid().nullable().optional(),
  order: z.number().int().optional(),
});
doc({
  method: "PATCH",
  path: "/api/dialogue/:id",
  summary: "Edit bubble text/style/geometry",
  tag: "lettering",
  body: PatchDialogue,
});
letteringRoutes.patch("/dialogue/:id", async (c) => {
  const id = uuidParam(c, "id");
  const { db } = c.get("deps");
  const [d] = await db.select().from(dialogueLines).where(eq(dialogueLines.id, id));
  if (!d) throw notFound("Dialogue");
  await projectAccess(c, d.projectId, "write");
  await assertPageOpen(db, d.pageId);
  const input = await body(c, PatchDialogue);
  await checkRefs(db, { projectId: d.projectId, pageId: d.pageId }, input);
  const [row] = await db.update(dialogueLines).set(input).where(eq(dialogueLines.id, id)).returning();
  return c.json({ dialogue: row });
});
letteringRoutes.delete("/dialogue/:id", async (c) => {
  const id = uuidParam(c, "id");
  const { db } = c.get("deps");
  const [d] = await db.select().from(dialogueLines).where(eq(dialogueLines.id, id));
  if (!d) throw notFound("Dialogue");
  await projectAccess(c, d.projectId, "write");
  await assertPageOpen(db, d.pageId);
  await db.delete(dialogueLines).where(eq(dialogueLines.id, id));
  return c.json({ ok: true });
});

export const NewSfx = z.object({
  panelId: z.string().uuid().nullable().default(null),
  text: z.string().trim().min(1).max(100),
  style: asPatch(SfxStyle).optional(),
});
doc({
  method: "POST",
  path: "/api/pages/:id/sfx",
  summary: "Add a vector sound effect",
  tag: "lettering",
  body: NewSfx,
});
letteringRoutes.post("/pages/:id/sfx", async (c) => {
  const { page, project } = await loadPageProject(c, uuidParam(c, "id"), "write");
  if (page.status === "locked") throw conflict("Page is locked");
  const input = await body(c, NewSfx);
  const { db } = c.get("deps");
  await checkRefs(db, { projectId: project.id, pageId: page.id }, input);
  const [pn] = input.panelId
    ? await db
        .select()
        .from(panels)
        .where(and(eq(panels.id, input.panelId), eq(panels.pageId, page.id)))
    : [];
  const f = pn?.frame ?? { x: 0.3, y: 0.4, width: 0.4, height: 0.2 };
  const style = SfxStyle.parse({
    ...resolveLettering(project.settings).sfx,
    x: f.x + f.width * 0.55,
    y: f.y + f.height * 0.6,
    ...input.style,
  });
  const [row] = await db
    .insert(soundEffects)
    .values({ projectId: project.id, pageId: page.id, panelId: input.panelId, text: input.text, style })
    .returning();
  return c.json({ sfx: row }, 201);
});
const PatchSfx = z.object({
  text: z.string().max(100).optional(),
  style: SfxStyle.optional(),
  panelId: z.string().uuid().nullable().optional(),
});
letteringRoutes.patch("/sfx/:id", async (c) => {
  const id = uuidParam(c, "id");
  const { db } = c.get("deps");
  const [s] = await db.select().from(soundEffects).where(eq(soundEffects.id, id));
  if (!s) throw notFound("SFX");
  await projectAccess(c, s.projectId, "write");
  await assertPageOpen(db, s.pageId);
  const input = await body(c, PatchSfx);
  await checkRefs(db, { projectId: s.projectId, pageId: s.pageId }, input);
  const [row] = await db.update(soundEffects).set(input).where(eq(soundEffects.id, id)).returning();
  return c.json({ sfx: row });
});
letteringRoutes.delete("/sfx/:id", async (c) => {
  const id = uuidParam(c, "id");
  const { db } = c.get("deps");
  const [s] = await db.select().from(soundEffects).where(eq(soundEffects.id, id));
  if (!s) throw notFound("SFX");
  await projectAccess(c, s.projectId, "write");
  await assertPageOpen(db, s.pageId);
  await db.delete(soundEffects).where(eq(soundEffects.id, id));
  return c.json({ ok: true });
});

export const ApplyLettering = z.object({
  scope: z.enum(["page", "chapter", "project"]).default("page"),
  types: z
    .array(z.enum(["normal", "thought", "shout", "whisper", "narration", "system", "sfx"]))
    .min(1)
    .optional(),
  restyle: z.boolean().default(true),
  fit: z.boolean().default(true),
});
doc({
  method: "POST",
  path: "/api/pages/:id/lettering/apply-defaults",
  summary: "Apply project lettering defaults (style and/or fit-to-text) to existing text on a page, chapter or project",
  tag: "lettering",
  body: ApplyLettering,
});
/**
 * The pages a lettering pass over `scope` may change: a locked page is final, as the document save already enforces.
 * Asked for one locked page, that is a refusal; across a chapter or the project, locked pages are left as they are.
 */
function unlocked<P extends { status: string }>(scope: string, page: P, scoped: P[]) {
  if (scope === "page" && page.status === "locked") throw conflict("Page is locked");
  return scoped.filter((p) => p.status !== "locked");
}

letteringRoutes.post("/pages/:id/lettering/apply-defaults", async (c) => {
  const { page, project } = await loadPageProject(c, uuidParam(c, "id"), "write");
  const input = await body(c, ApplyLettering);
  const { db } = c.get("deps");
  const lettering = resolveLettering(project.settings);
  const wants = (t: string) => !input.types || input.types.includes(t as "normal");
  const scopePages = unlocked(
    input.scope,
    page,
    input.scope === "page"
      ? [page]
      : input.scope === "chapter"
        ? await db.select().from(pages).where(eq(pages.chapterId, page.chapterId))
        : await db.select().from(pages).where(eq(pages.projectId, project.id)),
  );
  const pageIds = scopePages.map((p) => p.id);
  const size = new Map(scopePages.map((p) => [p.id, { w: p.width, h: p.height }]));
  const counts = { bubbles: 0, narration: 0, sfx: 0 };
  await db.transaction(async (tx) => {
    const restyle = (text: string, b: Bubble, pageId: string) => {
      const dims = size.get(pageId)!;
      let next = input.restyle ? applyTypeStyle(b, lettering) : b;
      if (input.fit) next = refitBubble(text, next, dims.w, dims.h, lettering.maxWidth);
      return Bubble.parse(next);
    };
    for (const d of await tx.select().from(dialogueLines).where(inArray(dialogueLines.pageId, pageIds))) {
      if (!wants(d.bubble.type)) continue;
      await tx
        .update(dialogueLines)
        .set({ bubble: restyle(d.text, d.bubble, d.pageId) })
        .where(eq(dialogueLines.id, d.id));
      counts.bubbles++;
    }
    for (const n of await tx.select().from(narrationLines).where(inArray(narrationLines.pageId, pageIds))) {
      if (!n.box || !n.pageId || !wants(n.box.type)) continue;
      await tx
        .update(narrationLines)
        .set({ box: restyle(n.text, n.box, n.pageId) })
        .where(eq(narrationLines.id, n.id));
      counts.narration++;
    }
    if (input.restyle && wants("sfx")) {
      for (const sf of await tx.select().from(soundEffects).where(inArray(soundEffects.pageId, pageIds))) {
        await tx
          .update(soundEffects)
          .set({ style: SfxStyle.parse(applySfxDefaults(sf.style, lettering)) })
          .where(eq(soundEffects.id, sf.id));
        counts.sfx++;
      }
    }
  });
  return c.json({ ok: true, pages: pageIds.length, ...counts });
});

const FitFaces = z.object({ scope: z.enum(["page", "chapter", "project"]).default("page") });
doc({
  method: "POST",
  path: "/api/pages/:id/lettering/fit-faces",
  summary:
    "Move speech bubbles and captions off the faces in the artwork and point each tail at its speaker's face, on a page, chapter or project. Uses the faces found by the consistency check; panels without one are left as they are and counted. Zero image calls.",
  tag: "lettering",
  body: FitFaces,
});
letteringRoutes.post("/pages/:id/lettering/fit-faces", async (c) => {
  const { page, project } = await loadPageProject(c, uuidParam(c, "id"), "write");
  const { scope } = await body(c, FitFaces);
  const { db } = c.get("deps");
  const scopePages = unlocked(
    scope,
    page,
    scope === "page"
      ? [page]
      : scope === "chapter"
        ? await db.select().from(pages).where(eq(pages.chapterId, page.chapterId))
        : await db.select().from(pages).where(eq(pages.projectId, project.id)),
  );
  const pageIds = scopePages.map((p) => p.id);
  const pnls = pageIds.length ? await db.select().from(panels).where(inArray(panels.pageId, pageIds)) : [];
  const artIds = pnls.map((p) => p.activeArtworkAssetId).filter((x): x is string => Boolean(x));
  const arts = artIds.length
    ? await db
        .select({ id: assets.id, width: assets.width, height: assets.height })
        .from(assets)
        .where(inArray(assets.id, artIds))
    : [];
  const lines = pageIds.length
    ? await db.select().from(dialogueLines).where(inArray(dialogueLines.pageId, pageIds))
    : [];
  const captions = pageIds.length
    ? await db.select().from(narrationLines).where(inArray(narrationLines.pageId, pageIds))
    : [];
  const cast = await db
    .select({ id: characters.id, name: characters.name })
    .from(characters)
    .where(eq(characters.projectId, project.id));
  const nameOf = new Map(cast.map((ch) => [ch.id, ch.name.toLowerCase()]));
  const counts = { panels: 0, bubbles: 0, captions: 0, withoutFaces: 0 };
  await db.transaction(async (tx) => {
    for (const pn of pnls) {
      const inPanel = lines.filter((l) => l.panelId === pn.id);
      const boxes = captions.filter((n) => n.panelId === pn.id && n.box);
      if (!inPanel.length && !boxes.length) continue;
      const qa = pn.qa as { assetId?: string; stale?: boolean; faces?: FaceBox[] } | null;
      const art = arts.find((a) => a.id === pn.activeArtworkAssetId);
      // Faces only count for the artwork they were found in.
      if (!qa?.faces || qa.stale || qa.assetId !== pn.activeArtworkAssetId || !art?.width || !art.height) {
        counts.withoutFaces++;
        continue;
      }
      const pg = scopePages.find((p) => p.id === pn.pageId)!;
      const crop = computeCrop(
        art.width,
        art.height,
        (pn.frame.width * pg.width) / (pn.frame.height * pg.height),
        pn.imageTransform,
      );
      const faces = facesOnPage(qa.faces, pn.frame, { width: art.width, height: art.height }, crop);
      const placed: { x: number; y: number; width: number; height: number }[] = [];
      const place = (text: string, b: Bubble) =>
        placeBubble({
          panel: pn.frame,
          text,
          fontSize: b.fontSize,
          pageW: pg.width,
          pageH: pg.height,
          avoid: [...faces, ...placed],
          readingDirection: pg.readingDirection ?? project.readingDirection,
          size: { width: b.width, height: b.height },
        });
      for (const l of inPanel.sort((a, b) => a.order - b.order)) {
        const rect = place(l.text, l.bubble);
        placed.push(rect);
        const speaker = l.characterId ? nameOf.get(l.characterId) : undefined;
        const face = speaker ? faces.find((f) => f.name.toLowerCase() === speaker) : undefined;
        const bubble = Bubble.parse({
          ...l.bubble,
          ...rect,
          tailTarget: face ? tailTowardFace(rect, face) : defaultTailTarget(rect, pn.frame),
        });
        await tx.update(dialogueLines).set({ bubble }).where(eq(dialogueLines.id, l.id));
        counts.bubbles++;
      }
      for (const n of boxes) {
        const rect = place(n.text, n.box!);
        placed.push(rect);
        await tx
          .update(narrationLines)
          .set({ box: Bubble.parse({ ...n.box!, ...rect }) })
          .where(eq(narrationLines.id, n.id));
        counts.captions++;
      }
      counts.panels++;
    }
  });
  return c.json({ ok: true, pages: pageIds.length, ...counts });
});

export const ClearLettering = z.object({ scope: z.enum(["page", "chapter", "project"]).default("page") });
doc({
  method: "POST",
  path: "/api/pages/:id/lettering/clear",
  summary:
    "Remove app lettering (speech bubbles, SFX, on-page narration captions) from a page, chapter or project. Narration lines and audio are kept.",
  tag: "lettering",
  body: ClearLettering,
});
letteringRoutes.post("/pages/:id/lettering/clear", async (c) => {
  const { page, project } = await loadPageProject(c, uuidParam(c, "id"), "write");
  const { scope } = await body(c, ClearLettering);
  const { db } = c.get("deps");
  const where =
    scope === "page"
      ? eq(pages.id, page.id)
      : scope === "chapter"
        ? eq(pages.chapterId, page.chapterId)
        : eq(pages.projectId, project.id);
  const pageIds = unlocked(scope, page, await db.select().from(pages).where(where)).map((r) => r.id);
  if (!pageIds.length) return c.json({ ok: true, pages: 0, bubbles: 0, sfx: 0, captions: 0 });
  const result = await db.transaction(async (tx) => {
    const bubbles = await tx
      .delete(dialogueLines)
      .where(inArray(dialogueLines.pageId, pageIds))
      .returning({ id: dialogueLines.id });
    const sfx = await tx
      .delete(soundEffects)
      .where(inArray(soundEffects.pageId, pageIds))
      .returning({ id: soundEffects.id });
    const captions = await tx
      .update(narrationLines)
      .set({ showOnPage: false, box: null })
      .where(and(inArray(narrationLines.pageId, pageIds), eq(narrationLines.showOnPage, true)))
      .returning({ id: narrationLines.id });
    return { bubbles: bubbles.length, sfx: sfx.length, captions: captions.length };
  });
  await recordAudit(db, {
    userId: user(c).id,
    projectId: project.id,
    action: "lettering.clear",
    targetId: page.id,
    metadata: { scope, ...result },
    requestId: c.get("requestId"),
  });
  return c.json({ ok: true, pages: pageIds.length, ...result });
});
