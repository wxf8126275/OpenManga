import {
  and,
  asc,
  assets,
  characterOutfits,
  characters,
  characterVersions,
  desc,
  eq,
  generationJobs,
  inArray,
  isNull,
  locations,
  locationVersions,
  outfitAssignments,
  pages,
  panelSpecs,
  panels,
  props,
  propVersions,
  sql,
} from "@openmanga/db";
import { clampFrame, PRIORITY, splitFrame } from "@openmanga/domain";
import { panelPromptsV5 } from "@openmanga/prompts";
import {
  CameraAngle,
  Frame,
  ImageTransform,
  PanelEffects,
  PanelGuide,
  PanelSeam,
  ShotType,
  ShotVideo,
  ShotVideoPatch,
  StoredPanelSpec,
} from "@openmanga/schemas";
import { altTextFor, outfitReferenceAssets, outfitTimeline, resolveOutfits } from "@openmanga/services";
import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../context.ts";
import { entityAccess, projectAccess } from "../lib/access.ts";
import {
  AiChoiceInput,
  assertBatchable,
  assertBudget,
  BatchInput,
  batchParameters,
  queueTextBatchSubmit,
  textRun,
} from "../lib/ai.ts";
import { badRequest, body, conflict, notFound, user, uuidParam } from "../lib/http.ts";
import { doc } from "../lib/openapi.ts";
import {
  artworkVersions,
  checkRefs,
  emptySpec,
  GUIDE_ASSET_TYPES,
  loadPageProject,
  loadPanel,
  lockPage,
  reopens,
} from "../lib/page-access.ts";

export const panelEditingRoutes = new Hono<AppEnv>();

export const AddPanel = z.object({ frame: Frame.optional(), duplicateOf: z.string().uuid().optional() });
doc({
  method: "POST",
  path: "/api/pages/:id/panels",
  summary: "Add or duplicate a panel",
  tag: "panels",
  body: AddPanel,
});
panelEditingRoutes.post("/pages/:id/panels", async (c) => {
  const { page, project } = await loadPageProject(c, uuidParam(c, "id"), "write");
  const input = await body(c, AddPanel);
  const { db } = c.get("deps");
  const created = await db.transaction(async (tx) => {
    await lockPage(tx, page.id);
    const [max] = await tx
      .select({ n: sql<number>`coalesce(max(${panels.order}),0)::int` })
      .from(panels)
      .where(eq(panels.pageId, page.id));
    const order = (max?.n ?? 0) + 1;
    if (input.duplicateOf) {
      const [src] = await tx
        .select()
        .from(panels)
        .where(and(eq(panels.id, input.duplicateOf), eq(panels.projectId, project.id)));
      if (!src) throw notFound("Panel");
      const [spec] = await tx
        .select()
        .from(panelSpecs)
        .where(eq(panelSpecs.panelId, src.id))
        .orderBy(desc(panelSpecs.versionNumber))
        .limit(1);
      const f = src.frame;
      const frame = input.frame ?? clampFrame({ ...f, x: f.x + 0.03, y: f.y + 0.03 });
      const [pn] = await tx
        .insert(panels)
        .values({
          ...src,
          id: undefined,
          pageId: page.id,
          order,
          frame,
          status: src.activeArtworkAssetId ? "ready" : "planned",
          approvalStatus: "draft",
          createdAt: undefined,
          updatedAt: undefined,
        })
        .returning();
      await tx.insert(panelSpecs).values({
        panelId: pn!.id,
        versionNumber: 1,
        spec: { ...(spec?.spec ?? emptySpec()), dialogueIds: [], narrationIds: [], sfxIds: [] },
        source: "user",
      });
      return pn!;
    }
    const frame = input.frame ?? { x: 0.3, y: 0.4, width: 0.4, height: 0.2 };
    const [pn] = await tx
      .insert(panels)
      .values({ projectId: project.id, pageId: page.id, sceneId: page.sceneId, order, frame: clampFrame(frame) })
      .returning();
    await tx.insert(panelSpecs).values({ panelId: pn!.id, versionNumber: 1, spec: emptySpec(), source: "user" });
    await tx.update(pages).set({ layoutTemplate: null }).where(eq(pages.id, page.id));
    return pn!;
  });
  return c.json({ panel: created }, 201);
});

/** Panel numbering on a page changes one request at a time: every route that writes a panel's order takes this. */

const Reorder = z.object({ panelIds: z.array(z.string().uuid()).min(1).max(50) });
doc({
  method: "POST",
  path: "/api/pages/:id/reorder-panels",
  summary: "Set panel reading order",
  tag: "panels",
  body: Reorder,
});
panelEditingRoutes.post("/pages/:id/reorder-panels", async (c) => {
  const { page } = await loadPageProject(c, uuidParam(c, "id"), "write");
  const { panelIds } = await body(c, Reorder);
  const { db } = c.get("deps");
  await db.transaction(async (tx) => {
    // The listed panels first, in that order, then the rest as they were: numbering only the listed ones left the
    // others sharing their orders, and reading order and the video's shot order became a toss-up.
    await lockPage(tx, page.id);
    const all = await tx
      .select({ id: panels.id })
      .from(panels)
      .where(eq(panels.pageId, page.id))
      .orderBy(asc(panels.order), asc(panels.createdAt));
    const listed = panelIds.filter((id, i) => panelIds.indexOf(id) === i && all.some((p) => p.id === id));
    const ordered = [...listed, ...all.map((p) => p.id).filter((id) => !listed.includes(id))];
    for (const [i, id] of ordered.entries())
      await tx
        .update(panels)
        .set({ order: i + 1 })
        .where(eq(panels.id, id));
  });
  return c.json({ ok: true });
});

doc({
  method: "POST",
  path: "/api/pages/:id/prepare-prompts",
  summary: "Queue DeepSeek prompt preparation for all panels on the page",
  tag: "panels",
});
panelEditingRoutes.post("/pages/:id/prepare-prompts", async (c) => {
  const { page, project } = await loadPageProject(c, uuidParam(c, "id"), "generate");
  const { ai, batch } = await body(c, z.object({ ai: AiChoiceInput, batch: BatchInput }));
  const deps = c.get("deps");
  await assertBudget(c, project.id);
  const run = await textRun(c, ai);
  assertBatchable(c, batch, run.provider);
  const promptsBatchId = batch ? crypto.randomUUID() : null;
  const job = await deps.db.transaction((tx) =>
    deps.jobs.createGenerationJob(
      tx,
      {
        projectId: project.id,
        userId: user(c).id,
        kind: "page_prompts",
        priority: PRIORITY.single,
        targetType: "page",
        targetId: page.id,
        batchId: promptsBatchId,
        templateName: panelPromptsV5.name,
        templateVersion: panelPromptsV5.version,
        provider: run.provider,
        model: run.model,
        parameters: { ...run.parameters, ...batchParameters(batch) },
        input: { pageId: page.id },
      },
      { enqueue: !batch },
    ),
  );
  if (promptsBatchId) await queueTextBatchSubmit(c, { projectId: project.id, batchId: promptsBatchId, ai });
  await deps.jobs.kick();
  return c.json({ job }, 202);
});

// ---------------------------------------------------------------- panels

doc({
  method: "GET",
  path: "/api/panels/:id",
  summary: "Panel detail: spec history, artwork versions, jobs",
  tag: "panels",
});
panelEditingRoutes.get("/panels/:id", async (c) => {
  const { panel, page } = await loadPanel(c, uuidParam(c, "id"), "read");
  const { db } = c.get("deps");
  const specs = await db
    .select()
    .from(panelSpecs)
    .where(eq(panelSpecs.panelId, panel.id))
    .orderBy(desc(panelSpecs.versionNumber));
  const jobs = await db
    .select()
    .from(generationJobs)
    .where(eq(generationJobs.targetId, panel.id))
    .orderBy(desc(generationJobs.createdAt))
    .limit(50);
  const versions = await artworkVersions(db, panel.id, panel.projectId);
  const charVersions = panel.characterVersionIds.length
    ? await db
        .select({
          id: characterVersions.id,
          versionNumber: characterVersions.versionNumber,
          status: characterVersions.status,
          characterId: characters.id,
          name: characters.name,
        })
        .from(characterVersions)
        .innerJoin(characters, eq(characters.id, characterVersions.characterId))
        .where(inArray(characterVersions.id, panel.characterVersionIds))
    : [];
  return c.json({ panel, page, specs, jobs, versions, characters: charVersions });
});

export const PatchPanel = z.object({
  frame: Frame.optional(),
  /** Comic effects over the art; null or [] removes them. */
  effects: PanelEffects.nullable().optional(),
  imageTransform: ImageTransform.optional(),
  shotType: ShotType.optional(),
  cameraAngle: CameraAngle.nullable().optional(),
  storyBeat: z.string().max(2000).optional(),
  locationVersionId: z.string().uuid().nullable().optional(),
  characterVersionIds: z.array(z.string().uuid()).max(12).optional(),
  propVersionIds: z.array(z.string().uuid()).max(12).optional(),
  promptOverride: z.string().max(32_000).nullable().optional(),
  /** Vertical strips: how this panel meets the one before it. Null clears it back to the project's plain gap. */
  seam: PanelSeam.nullable().optional(),
  /**
   * The panel as a video shot: camera motion, fade at the cut into it, disabled, its own hold, its clip and clip prompt,
   * its clip's sound and text on screen. Only the fields given change; null resets every default.
   */
  video: ShotVideoPatch.nullable().optional(),
  /**
   * Layout sketch sent with the generation (composition and poses only): any image asset of this project, e.g. one
   * uploaded with POST /api/panels/:id/guide. Null removes it.
   */
  guide: PanelGuide.nullable().optional(),
  /** Clear-only: prepared prompt text is written by the text model, never authored by hand through this route. */
  promptDraft: z.null().optional(),
  approvalStatus: z.enum(["draft", "approved", "locked", "superseded"]).optional(),
  sceneId: z.string().uuid().nullable().optional(),
  /** What the panel shows, for readers who cannot see it (EPUB, readers). Null: made from its beat, words and sounds. */
  altText: z.string().trim().max(2000).nullable().optional(),
});
doc({
  method: "GET",
  path: "/api/pages/:id/alt-text",
  summary:
    "A page's alt text for readers who cannot see it: each panel's (written by hand, or made from its story beat, dialogue and sound effects) and the page's, its panels' in reading order.",
  tag: "pages",
});
panelEditingRoutes.get("/pages/:id/alt-text", async (c) => {
  const id = uuidParam(c, "id");
  await entityAccess(c, "page", id, "read");
  const alts = await altTextFor(c.get("deps").db, [id]);
  return c.json(alts.get(id) ?? { alt: "", panels: [] });
});

doc({
  method: "PATCH",
  path: "/api/panels/:id",
  summary: "Edit panel fields, cast, location, prompt override, approval",
  tag: "panels",
  body: PatchPanel,
});
panelEditingRoutes.patch("/panels/:id", async (c) => {
  const { panel, project } = await loadPanel(c, uuidParam(c, "id"), "write");
  const input = await body(c, PatchPanel);
  await checkRefs(c.get("deps").db, { projectId: project.id }, { sceneId: input.sceneId });
  // Describing a finished panel is not changing it: alt text stays editable when the panel is locked.
  const changes = Object.keys(input).filter((k) => k !== "altText");
  if (panel.approvalStatus === "locked" && changes.length && (input.approvalStatus === undefined || changes.length > 1))
    throw conflict("Panel is locked");
  if (reopens(panel.approvalStatus, input.approvalStatus)) await projectAccess(c, project.id, "manage");
  const { db } = c.get("deps");
  if (input.characterVersionIds?.length) {
    const found = await db
      .select({ id: characterVersions.id })
      .from(characterVersions)
      .innerJoin(characters, eq(characters.id, characterVersions.characterId))
      .where(and(inArray(characterVersions.id, input.characterVersionIds), eq(characters.projectId, project.id)));
    if (found.length !== new Set(input.characterVersionIds).size) throw badRequest("Unknown character version");
  }
  // Same check for the other two: an unscoped id here ends up in the compiled prompt (and in the references sent
  // to the model), which would read another project's location or prop description back to the caller.
  if (input.locationVersionId) {
    const [found] = await db
      .select({ id: locationVersions.id })
      .from(locationVersions)
      .innerJoin(locations, eq(locations.id, locationVersions.locationId))
      .where(and(eq(locationVersions.id, input.locationVersionId), eq(locations.projectId, project.id)));
    if (!found) throw badRequest("Unknown location version");
  }
  if (input.propVersionIds?.length) {
    const found = await db
      .select({ id: propVersions.id })
      .from(propVersions)
      .innerJoin(props, eq(props.id, propVersions.propId))
      .where(and(inArray(propVersions.id, input.propVersionIds), eq(props.projectId, project.id)));
    if (found.length !== new Set(input.propVersionIds).size) throw badRequest("Unknown prop version");
  }
  // The guide is sent to the image model, so it must be an image of this project that is not in the trash.
  if (input.guide) {
    const [a] = await db
      .select({ id: assets.id })
      .from(assets)
      .where(
        and(
          eq(assets.id, input.guide.assetId),
          eq(assets.projectId, project.id),
          isNull(assets.deletedAt),
          inArray(assets.type, [...GUIDE_ASSET_TYPES]),
        ),
      );
    if (!a) throw badRequest("Unknown guide image: use an image asset of this project");
  }
  if (input.video?.clipAssetId) {
    const a = await c.get("deps").assets.get(input.video.clipAssetId);
    if (!a || a.deletedAt || a.type !== "panel_clip" || (a.metadata as { panelId?: string }).panelId !== panel.id)
      throw badRequest("Unknown clip: use one of this panel's clips (GET /api/panels/:id/clips)");
  }
  const set: Partial<typeof panels.$inferInsert> = {
    ...input,
    frame: input.frame ? clampFrame(input.frame) : undefined,
    video:
      input.video === undefined
        ? undefined
        : input.video && ShotVideo.parse({ ...(panel.video ?? {}), ...input.video }),
  };
  if (input.promptOverride !== undefined && panel.status === "planned" && input.promptOverride)
    set.status = "prompt-ready";
  const [row] = await db.update(panels).set(set).where(eq(panels.id, panel.id)).returning();
  return c.json({ panel: row });
});

const PutSpec = z.object({ spec: StoredPanelSpec });
doc({
  method: "PUT",
  path: "/api/panels/:id/spec",
  summary: "Save a new PanelSpec version (user edit)",
  tag: "panels",
  body: PutSpec,
});
panelEditingRoutes.put("/panels/:id/spec", async (c) => {
  const { panel } = await loadPanel(c, uuidParam(c, "id"), "write");
  if (panel.approvalStatus === "locked") throw conflict("Panel is locked");
  const { spec } = await body(c, PutSpec);
  const { db } = c.get("deps");
  const row = await db.transaction(async (tx) => {
    const [max] = await tx
      .select({ n: sql<number>`coalesce(max(${panelSpecs.versionNumber}),0)::int` })
      .from(panelSpecs)
      .where(eq(panelSpecs.panelId, panel.id));
    const [s] = await tx
      .insert(panelSpecs)
      .values({ panelId: panel.id, versionNumber: (max?.n ?? 0) + 1, spec, source: "user" })
      .returning();
    await tx
      .update(panels)
      .set({ shotType: spec.shotType, cameraAngle: spec.cameraAngle, storyBeat: spec.beat, promptDraft: null })
      .where(eq(panels.id, panel.id));
    return s;
  });
  return c.json({ spec: row });
});

doc({
  method: "GET",
  path: "/api/panels/:id/outfits",
  summary: "What each character on the panel wears, where that was set, and the outfits they could wear",
  tag: "panels",
});
panelEditingRoutes.get("/panels/:id/outfits", async (c) => {
  const { panel } = await loadPanel(c, uuidParam(c, "id"), "read");
  const { db } = c.get("deps");
  const rows = panel.characterVersionIds.length
    ? await db
        .select({ v: characterVersions, c: characters })
        .from(characterVersions)
        .innerJoin(characters, eq(characters.id, characterVersions.characterId))
        .where(inArray(characterVersions.id, panel.characterVersionIds))
    : [];
  rows.sort((a, b) => panel.characterVersionIds.indexOf(a.v.id) - panel.characterVersionIds.indexOf(b.v.id));
  const [spec] = await db
    .select()
    .from(panelSpecs)
    .where(eq(panelSpecs.panelId, panel.id))
    .orderBy(desc(panelSpecs.versionNumber))
    .limit(1);
  const textOf = (ch: (typeof rows)[number]["c"]) =>
    spec?.spec.characters.find((x) => x.characterId === ch.id || x.characterId === ch.analysisKey)?.outfit ?? "";
  const ids = rows.map((r) => r.c.id);
  const outfits = ids.length
    ? await db
        .select()
        .from(characterOutfits)
        .where(inArray(characterOutfits.characterId, ids))
        .orderBy(asc(characterOutfits.createdAt))
    : [];
  const worn = await resolveOutfits(
    db,
    panel.id,
    rows.map((r) => ({ id: r.c.id, text: textOf(r.c), versionId: r.v.id })),
  );
  const timeline = await outfitTimeline(db, ids);
  const characterList = [];
  for (const { c: ch, v } of rows) {
    const mine = outfits.filter((o) => o.characterId === ch.id);
    const refs = await outfitReferenceAssets(
      db,
      mine.map((o) => o.id),
      v.id,
    );
    const w = worn.get(ch.id);
    characterList.push({
      characterId: ch.id,
      analysisKey: ch.analysisKey,
      name: ch.name,
      text: textOf(ch),
      outfits: mine.map((o) => ({ ...o, referenceAssetId: refs.get(o.id)?.id ?? null })),
      worn: w ? { outfitId: w.outfit.id, source: w.source, since: w.assignment ?? null } : null,
      here: timeline
        .filter((t) => t.characterId === ch.id && t.panelId === panel.id)
        .map((t) => ({ id: t.id, scope: t.scope, outfitId: t.outfitId })),
    });
  }
  return c.json({ characters: characterList });
});

export const SetOutfit = z.object({
  characterId: z.string().uuid(),
  outfitId: z.string().uuid(),
  /** "onward": from this panel until the next change, across chapters. "panel": this panel only. */
  scope: z.enum(["onward", "panel"]),
});
doc({
  method: "PUT",
  path: "/api/panels/:id/outfits",
  summary: "Dress a character in an outfit from this panel on, or on this panel only",
  tag: "panels",
  body: SetOutfit,
});
panelEditingRoutes.put("/panels/:id/outfits", async (c) => {
  const { panel } = await loadPanel(c, uuidParam(c, "id"), "write");
  if (panel.approvalStatus === "locked") throw conflict("Panel is locked");
  const input = await body(c, SetOutfit);
  const { db } = c.get("deps");
  const [o] = await db
    .select({ o: characterOutfits })
    .from(characterOutfits)
    .innerJoin(characters, eq(characters.id, characterOutfits.characterId))
    .where(
      and(
        eq(characterOutfits.id, input.outfitId),
        eq(characterOutfits.characterId, input.characterId),
        eq(characters.projectId, panel.projectId),
      ),
    );
  if (!o) throw notFound("Outfit");
  const row = await db.transaction(async (tx) => {
    // A change from here on replaces a one-panel override here, which would otherwise hide it on this very panel.
    if (input.scope === "onward")
      await tx
        .delete(outfitAssignments)
        .where(
          and(
            eq(outfitAssignments.characterId, input.characterId),
            eq(outfitAssignments.panelId, panel.id),
            eq(outfitAssignments.scope, "panel"),
          ),
        );
    const [a] = await tx
      .insert(outfitAssignments)
      .values({ projectId: panel.projectId, panelId: panel.id, ...input })
      .onConflictDoUpdate({
        target: [outfitAssignments.characterId, outfitAssignments.panelId, outfitAssignments.scope],
        set: { outfitId: input.outfitId },
      })
      .returning();
    return a;
  });
  return c.json({ assignment: row });
});

doc({
  method: "DELETE",
  path: "/api/outfit-assignments/:id",
  summary: "Remove an outfit change; the panels it covered fall back to the one before it",
  tag: "panels",
});
panelEditingRoutes.delete("/outfit-assignments/:id", async (c) => {
  const id = uuidParam(c, "id");
  const { db } = c.get("deps");
  const [a] = await db.select().from(outfitAssignments).where(eq(outfitAssignments.id, id));
  if (!a) throw notFound("Outfit change");
  const { panel } = await loadPanel(c, a.panelId, "write");
  if (panel.approvalStatus === "locked") throw conflict("Panel is locked");
  await db.delete(outfitAssignments).where(eq(outfitAssignments.id, id));
  return c.json({ ok: true });
});

doc({ method: "DELETE", path: "/api/panels/:id", summary: "Remove panel", tag: "panels" });
panelEditingRoutes.delete("/panels/:id", async (c) => {
  // Owner only: an editor turns a panel off instead ("leave out of videos"), which loses nothing. Pages and scenes
  // have no off switch, so editors may still delete those.
  const { panel } = await loadPanel(c, uuidParam(c, "id"), "delete");
  const { db } = c.get("deps");
  await db.transaction(async (tx) => {
    await lockPage(tx, panel.pageId);
    await tx.delete(panels).where(eq(panels.id, panel.id));
    const rest = await tx.select().from(panels).where(eq(panels.pageId, panel.pageId)).orderBy(asc(panels.order));
    for (const [i, p] of rest.entries())
      await tx
        .update(panels)
        .set({ order: i + 1 })
        .where(eq(panels.id, p.id));
    await tx.update(pages).set({ layoutTemplate: null }).where(eq(pages.id, panel.pageId));
  });
  return c.json({ ok: true });
});

const Split = z.object({ direction: z.enum(["horizontal", "vertical"]) });
doc({ method: "POST", path: "/api/panels/:id/split", summary: "Split panel into two", tag: "panels", body: Split });
panelEditingRoutes.post("/panels/:id/split", async (c) => {
  const { panel, project } = await loadPanel(c, uuidParam(c, "id"), "write");
  const { direction } = await body(c, Split);
  const { db } = c.get("deps");
  const [a, b] = splitFrame(panel.frame, direction, project.settings.pageGutter);
  const created = await db.transaction(async (tx) => {
    await lockPage(tx, panel.pageId);
    // Read again under the lock: a reorder may have moved it since it was loaded.
    const [now] = await tx.select({ order: panels.order }).from(panels).where(eq(panels.id, panel.id));
    if (!now) throw notFound("Panel");
    await tx
      .update(panels)
      .set({ order: sql`${panels.order} + 1` })
      .where(and(eq(panels.pageId, panel.pageId), sql`${panels.order} > ${now.order}`));
    await tx.update(panels).set({ frame: a }).where(eq(panels.id, panel.id));
    const [spec] = await tx
      .select()
      .from(panelSpecs)
      .where(eq(panelSpecs.panelId, panel.id))
      .orderBy(desc(panelSpecs.versionNumber))
      .limit(1);
    const [pn] = await tx
      .insert(panels)
      .values({
        projectId: project.id,
        pageId: panel.pageId,
        sceneId: panel.sceneId,
        order: now.order + 1,
        frame: b,
        shotType: panel.shotType,
        cameraAngle: panel.cameraAngle,
        storyBeat: panel.storyBeat,
        locationVersionId: panel.locationVersionId,
        characterVersionIds: panel.characterVersionIds,
        propVersionIds: panel.propVersionIds,
      })
      .returning();
    await tx.insert(panelSpecs).values({
      panelId: pn!.id,
      versionNumber: 1,
      spec: { ...(spec?.spec ?? emptySpec()), dialogueIds: [], narrationIds: [], sfxIds: [] },
      source: "user",
    });
    await tx.update(pages).set({ layoutTemplate: null }).where(eq(pages.id, panel.pageId));
    return pn!;
  });
  return c.json({ panel: created }, 201);
});
