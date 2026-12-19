import {
  and,
  asc,
  assets,
  eq,
  generationJobs,
  generationOutputs,
  inArray,
  isNull,
  pages,
  panels,
  snapshotAssets,
  sql,
} from "@openmanga/db";
import { batchModel, estimateCostUsd, PRIORITY } from "@openmanga/domain";
import { panelCheckV1 } from "@openmanga/prompts";
import { PanelGuide } from "@openmanga/schemas";
import { credentialOwnedBy, projectBudget, recordAudit } from "@openmanga/services";
import type { Context } from "hono";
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
  checkImageChoice,
  queueTextBatchSubmit,
  textRun,
} from "../lib/ai.ts";
import { badRequest, body, conflict, notFound, query, user, uuidParam } from "../lib/http.ts";
import { doc } from "../lib/openapi.ts";
import { artworkVersions, loadPanel } from "../lib/page-access.ts";
import { readImageUpload } from "../lib/uploads.ts";

export const panelGenerationRoutes = new Hono<AppEnv>();

const PreviewQuery = z.object({ credentialId: z.string().uuid().optional(), model: z.string().max(200).optional() });
doc({
  method: "GET",
  path: "/api/panels/:id/prompt-preview",
  summary: "Prompt inspector before generation: compiled prompt + reference plan",
  tag: "panels",
  query: PreviewQuery,
});
panelGenerationRoutes.get("/panels/:id/prompt-preview", async (c) => {
  const { panel } = await loadPanel(c, uuidParam(c, "id"), "read");
  // The picked key travels in the query so the preview names the model this user's run would use, not the default.
  const q = query(c, PreviewQuery);
  const ai = q.credentialId || q.model ? { credentialId: q.credentialId ?? null, model: q.model ?? null } : null;
  return c.json(await c.get("deps").planner.previewPanel(panel.id, ai, user(c).id));
});

const REGEN_OPERATIONS = [
  "same_prompt",
  "edited_prompt",
  "change_expression",
  "change_pose",
  "change_camera",
  "change_background",
  "change_outfit",
  "remove_object",
  "add_object",
  "reframe",
] as const;
export const GenerateInput = z.object({
  operation: z.enum(REGEN_OPERATIONS).default("same_prompt"),
  instruction: z.string().max(2000).optional(),
  promptOverride: z.string().max(32_000).optional(),
  ai: AiChoiceInput,
});
doc({
  method: "POST",
  path: "/api/panels/:id/generate",
  summary: "Generate / regenerate a panel (always creates a new artwork version)",
  tag: "panels",
  body: GenerateInput,
});
panelGenerationRoutes.post("/panels/:id/generate", async (c) => {
  const { panel } = await loadPanel(c, uuidParam(c, "id"), "generate");
  // Invariant: an approved/locked panel is immutable. Bulk generation already filters these out; these routes
  // wrote new artwork over a locked panel and reset its review state while it still read as locked.
  if (panel.approvalStatus === "locked") throw conflict("Panel is locked");
  const input = await body(c, GenerateInput);
  const deps = c.get("deps");
  // Keyed on a job that is actually in flight rather than the panel's status column, which stays behind when a
  // job is cancelled: two clicks used to queue two paid generations for one panel, both activating their output.
  const [inFlight] = await deps.db
    .select({ id: generationJobs.id })
    .from(generationJobs)
    .where(
      and(
        eq(generationJobs.targetId, panel.id),
        eq(generationJobs.kind, "panel_generation"),
        // "submitted" counts as in flight: the panel is waiting in a provider batch we have already paid for.
        inArray(generationJobs.status, ["queued", "submitted", "processing"]),
      ),
    )
    .limit(1);
  if (inFlight) throw conflict("This panel is already generating; wait for it or cancel that job");
  await assertBudget(c, panel.projectId);
  await checkImageChoice(c, input.ai);
  let override = input.promptOverride ?? null;
  if (input.operation !== "same_prompt" && input.operation !== "edited_prompt" && input.instruction) {
    const base = override ?? (await deps.planner.previewPanel(panel.id)).compiledPrompt;
    override = `${base}\n\nREVISION REQUEST (${input.operation.replace(/_/g, " ")}):\n${input.instruction.trim()}\nKeep everything else consistent with the requirements above.`;
  }
  if (input.operation === "edited_prompt" && input.promptOverride) {
    await deps.db.update(panels).set({ promptOverride: input.promptOverride }).where(eq(panels.id, panel.id));
  }
  const job = await deps.planner.enqueuePanel(panel.id, user(c).id, {
    priority: PRIORITY.single,
    promptOverride: override,
    regenerationOf: panel.activeArtworkAssetId,
    operation: input.operation,
    ai: input.ai,
  });
  await deps.jobs.kick();
  return c.json({ job }, 202);
});

doc({
  method: "POST",
  path: "/api/panels/:id/mask",
  summary: "Upload a painted mask (PNG, same size as artwork)",
  tag: "panels",
});
panelGenerationRoutes.post("/panels/:id/mask", async (c) => {
  const { panel, project } = await loadPanel(c, uuidParam(c, "id"), "write");
  const up = await readImageUpload(c);
  if (up.mime !== "image/png") throw badRequest("Mask must be a PNG");
  const deps = c.get("deps");
  const asset = await deps.assets.store({
    projectId: project.id,
    ownerUserId: user(c).id,
    type: "panel_mask",
    data: up.data,
    mimeType: up.mime,
    width: up.width,
    height: up.height,
    metadata: { panelId: panel.id, sourceAssetId: panel.activeArtworkAssetId },
  });
  return c.json({ asset: { id: asset.id, width: asset.width, height: asset.height } }, 201);
});

/** Images a panel guide may point at: uploads, references and artwork. Masks, derivatives and exports are not art. */

doc({
  method: "POST",
  path: "/api/panels/:id/guide",
  summary:
    "Upload a layout guide for the panel (multipart: file, optional strength=loose|strict): a rough sketch, pose or composition thumbnail sent with generation for its layout only. Replaces any current guide; clear it with PATCH guide: null.",
  tag: "panels",
});
panelGenerationRoutes.post("/panels/:id/guide", async (c) => {
  const { panel, project } = await loadPanel(c, uuidParam(c, "id"), "write");
  if (panel.approvalStatus === "locked") throw conflict("Panel is locked");
  const up = await readImageUpload(c);
  const strength = PanelGuide.shape.strength.safeParse(up.form.get("strength") ?? undefined);
  if (!strength.success) throw badRequest("strength must be loose or strict");
  const deps = c.get("deps");
  const asset = await deps.assets.store({
    projectId: project.id,
    ownerUserId: user(c).id,
    type: "source_image",
    data: up.data,
    mimeType: up.mime,
    width: up.width,
    height: up.height,
    metadata: { role: "panel_guide", panelId: panel.id, originalName: up.originalName },
  });
  const [row] = await deps.db
    .update(panels)
    // A new or redrawn sketch keeps the pose already typed for it.
    .set({ guide: { assetId: asset.id, strength: strength.data, pose: panel.guide?.pose ?? "" } })
    .where(eq(panels.id, panel.id))
    .returning();
  await recordAudit(deps.db, {
    userId: user(c).id,
    projectId: project.id,
    action: "panel.guide",
    targetType: "panel",
    targetId: panel.id,
    metadata: { assetId: asset.id, bytes: up.data.byteLength },
    requestId: c.get("requestId"),
  });
  return c.json({ panel: row, asset: { id: asset.id, width: asset.width, height: asset.height } }, 201);
});

export const EditInput = z.object({
  maskAssetId: z.string().uuid(),
  instruction: z.string().trim().min(3).max(2000),
  operation: z.string().max(64).optional(),
  sourceAssetId: z.string().uuid().optional(),
  ai: AiChoiceInput,
});
doc({
  method: "POST",
  path: "/api/panels/:id/edit",
  summary: "Masked edit: full-res panel + full-res mask + small refs",
  tag: "panels",
  body: EditInput,
});
panelGenerationRoutes.post("/panels/:id/edit", async (c) => {
  const { panel } = await loadPanel(c, uuidParam(c, "id"), "generate");
  // Invariant: an approved/locked panel is immutable. Bulk generation already filters these out; these routes
  // wrote new artwork over a locked panel and reset its review state while it still read as locked.
  if (panel.approvalStatus === "locked") throw conflict("Panel is locked");
  const input = await body(c, EditInput);
  const deps = c.get("deps");
  await assertBudget(c, panel.projectId);
  await checkImageChoice(c, input.ai);
  const job = await deps.planner.enqueueEdit(panel.id, user(c).id, input);
  await deps.jobs.kick();
  return c.json({ job }, 202);
});

doc({
  method: "POST",
  path: "/api/panels/:id/artwork/upload",
  summary: "Upload your own artwork for a panel (multipart: file) — fills the same slot generation would",
  tag: "panels",
});
panelGenerationRoutes.post("/panels/:id/artwork/upload", async (c) => {
  const { panel, project } = await loadPanel(c, uuidParam(c, "id"), "write");
  if (panel.approvalStatus === "locked") throw conflict("Panel is locked");
  const up = await readImageUpload(c);
  const deps = c.get("deps");
  const asset = await deps.assets.store({
    projectId: project.id,
    ownerUserId: user(c).id,
    type: "panel_art",
    data: up.data,
    mimeType: up.mime,
    width: up.width,
    height: up.height,
    // `panelId` is what makes this artwork *for this panel*: the version list and the activate route both key on
    // it, and nothing else distinguishes an uploaded asset from a generated one. `generationJobId` stays null,
    // which is why the version list joins the job table left rather than inner.
    metadata: { panelId: panel.id, uploaded: true, originalName: up.originalName },
  });
  // Uploading is the whole point of the route, so the panel shows it immediately. Earlier versions stay in the
  // history and can be brought back with the ordinary activate route.
  await deps.db.update(panels).set({ activeArtworkAssetId: asset.id, status: "ready" }).where(eq(panels.id, panel.id));
  await recordAudit(deps.db, {
    userId: user(c).id,
    projectId: project.id,
    action: "panel.upload_artwork",
    targetType: "panel",
    targetId: panel.id,
    metadata: { assetId: asset.id, bytes: up.data.byteLength, originalName: up.originalName },
    requestId: c.get("requestId"),
  });
  return c.json(
    {
      asset: { id: asset.id, width: asset.width, height: asset.height },
      activeAssetId: asset.id,
      versions: await artworkVersions(deps.db, panel.id, project.id),
    },
    201,
  );
});

doc({ method: "GET", path: "/api/panels/:id/versions", summary: "Artwork version history", tag: "panels" });
panelGenerationRoutes.get("/panels/:id/versions", async (c) => {
  const { panel } = await loadPanel(c, uuidParam(c, "id"), "read");
  return c.json({
    activeAssetId: panel.activeArtworkAssetId,
    versions: await artworkVersions(c.get("deps").db, panel.id, panel.projectId),
  });
});

doc({
  method: "POST",
  path: "/api/panels/:id/versions/:assetId/activate",
  summary: "Activate / revert to an artwork version",
  tag: "panels",
});
panelGenerationRoutes.post("/panels/:id/versions/:assetId/activate", async (c) => {
  const { panel, project } = await loadPanel(c, uuidParam(c, "id"), "write");
  if (panel.approvalStatus === "locked") throw conflict("Panel is locked");
  const assetId = uuidParam(c, "assetId");
  const { db } = c.get("deps");
  const [a] = await db
    .select()
    .from(assets)
    .where(
      and(
        eq(assets.id, assetId),
        eq(assets.projectId, project.id),
        eq(assets.type, "panel_art"),
        isNull(assets.deletedAt),
      ),
    );
  if (!a || a.metadata.panelId !== panel.id) throw notFound("Artwork version");
  await db.transaction(async (tx) => {
    await tx.update(panels).set({ activeArtworkAssetId: a.id, status: "ready" }).where(eq(panels.id, panel.id));
    if (a.generationJobId)
      await tx
        .update(generationOutputs)
        .set({ activated: true })
        .where(and(eq(generationOutputs.jobId, a.generationJobId), eq(generationOutputs.assetId, a.id)));
  });
  await recordAudit(db, {
    userId: user(c).id,
    projectId: project.id,
    action: "panel.activate_version",
    targetType: "panel",
    targetId: panel.id,
    metadata: { from: panel.activeArtworkAssetId, to: a.id },
    requestId: c.get("requestId"),
  });
  return c.json({ ok: true });
});

doc({
  method: "DELETE",
  path: "/api/panels/:id/versions/:assetId",
  summary: "Move an old artwork version to trash (not the active one)",
  tag: "panels",
});
panelGenerationRoutes.delete("/panels/:id/versions/:assetId", async (c) => {
  const { panel, project } = await loadPanel(c, uuidParam(c, "id"), "write");
  const assetId = uuidParam(c, "assetId");
  if (panel.activeArtworkAssetId === assetId) throw conflict("Activate another version before deleting the active one");
  const { db } = c.get("deps");
  const [snapshot] = await db
    .select({ id: snapshotAssets.snapshotId })
    .from(snapshotAssets)
    .where(eq(snapshotAssets.assetId, assetId))
    .limit(1);
  if (snapshot) throw conflict("This artwork is protected by a production snapshot. Delete that snapshot first.");
  const [a] = await db
    .update(assets)
    .set({ deletedAt: new Date() })
    .where(
      and(eq(assets.id, assetId), eq(assets.projectId, project.id), sql`${assets.metadata}->>'panelId' = ${panel.id}`),
    )
    .returning();
  if (!a) throw notFound("Artwork version");
  return c.json({ ok: true });
});

doc({
  method: "POST",
  path: "/api/panels/:id/review/dismiss",
  summary: "Clear the panel's review flag (e.g. after checking art generated on a content-policy fallback provider)",
  tag: "panels",
});
panelGenerationRoutes.post("/panels/:id/review/dismiss", async (c) => {
  const { panel } = await loadPanel(c, uuidParam(c, "id"), "write");
  const deps = c.get("deps");
  await deps.db.update(panels).set({ review: null }).where(eq(panels.id, panel.id));
  return c.json({ ok: true });
});

const CheckInput = z.object({ ai: AiChoiceInput, batch: BatchInput });
/** A chapter of 50 pages at 5 panels each, with room to spare. */
const MAX_BULK_CHECKS = 500;
doc({
  method: "POST",
  path: "/api/panels/:id/check",
  summary: "Queue a vision consistency check of the panel's active artwork (expected cast and headcount)",
  tag: "panels",
  body: CheckInput,
});
/**
 * The vision key a check runs on: the project's own, else the caller's picker (which may not read images). The
 * project's key is one member's, so it is used only when that member is the caller.
 */
async function checkChoice(
  c: Context<AppEnv>,
  project: { settings: { consistencyCheck?: { credentialId?: string | null; model?: string } } },
  ai: AiChoiceInput,
) {
  const cc = project.settings.consistencyCheck;
  return cc?.credentialId && (await credentialOwnedBy(c.get("deps").db, cc.credentialId, user(c).id))
    ? { credentialId: cc.credentialId, model: cc.model || null }
    : (ai ?? null);
}

/** Queue one panel's check inside a transaction; batched checks wait for the caller's batch submit. */
function createCheckJob(
  deps: AppEnv["Variables"]["deps"],
  tx: Parameters<Parameters<AppEnv["Variables"]["deps"]["db"]["transaction"]>[0]>[0],
  a: {
    projectId: string;
    userId: string;
    panelId: string;
    assetId: string;
    run: Awaited<ReturnType<typeof textRun>>;
    batch: boolean;
    batchId: string | null;
    priority: number;
  },
) {
  return deps.jobs.createGenerationJob(
    tx,
    {
      projectId: a.projectId,
      userId: a.userId,
      kind: "panel_check",
      priority: a.priority,
      targetType: "panel",
      targetId: a.panelId,
      batchId: a.batchId,
      templateName: panelCheckV1.name,
      templateVersion: panelCheckV1.version,
      provider: a.run.provider,
      model: a.run.model,
      parameters: { ...a.run.parameters, assetId: a.assetId, ...batchParameters(a.batch) },
      input: { panelId: a.panelId, assetId: a.assetId },
    },
    { enqueue: !a.batch },
  );
}

panelGenerationRoutes.post("/panels/:id/check", async (c) => {
  const { panel, project } = await loadPanel(c, uuidParam(c, "id"), "generate");
  const { ai, batch } = await body(c, CheckInput);
  if (!panel.activeArtworkAssetId) throw conflict("Panel has no artwork to check");
  // The project's own vision key wins: it was picked for this job, while `ai` is whatever the page's text picker
  // happens to hold, which may well be a model that cannot read images.
  const choice = await checkChoice(c, project, ai);
  await assertBudget(c, project.id);
  const run = await textRun(c, choice ?? null);
  const deps = c.get("deps");
  assertBatchable(c, batch, run.provider);
  const checkBatchId = batch ? crypto.randomUUID() : null;
  const job = await deps.db.transaction((tx) =>
    createCheckJob(deps, tx, {
      projectId: project.id,
      userId: user(c).id,
      panelId: panel.id,
      assetId: panel.activeArtworkAssetId!,
      run,
      batch,
      batchId: checkBatchId,
      priority: PRIORITY.single,
    }),
  );
  if (checkBatchId) await queueTextBatchSubmit(c, { projectId: project.id, batchId: checkBatchId, ai: choice ?? null });
  await deps.jobs.kick();
  return c.json({ job }, 202);
});

const BulkCheckInput = z.object({
  /** One page or one chapter; neither means the whole project. */
  scope: z.object({ pageId: z.string().uuid().optional(), chapterId: z.string().uuid().optional() }).default({}),
  /** Skip panels whose current artwork already has a check that found faces. */
  onlyUnchecked: z.boolean().default(true),
  confirm: z.boolean().default(false),
  ai: AiChoiceInput,
  batch: BatchInput,
});
doc({
  method: "POST",
  path: "/api/projects/:projectId/checks",
  summary:
    "Check all panels: queue the vision consistency check for every panel with artwork on a page, in a chapter or in the project. Without confirm=true returns the count and an estimate only.",
  tag: "generations",
  body: BulkCheckInput,
});
panelGenerationRoutes.post("/projects/:projectId/checks", async (c) => {
  const project = await projectAccess(c, uuidParam(c, "projectId"), "generate");
  const input = await body(c, BulkCheckInput);
  const deps = c.get("deps");
  const { pageId, chapterId } = input.scope;
  if (pageId) await entityAccess(c, "page", pageId, "read");
  if (chapterId) await entityAccess(c, "chapter", chapterId, "read");
  const rows = await deps.db
    .select({ id: panels.id, art: panels.activeArtworkAssetId, qa: panels.qa, status: panels.status })
    .from(panels)
    .innerJoin(pages, eq(pages.id, panels.pageId))
    .where(
      and(
        eq(panels.projectId, project.id),
        pageId ? eq(panels.pageId, pageId) : undefined,
        chapterId ? eq(pages.chapterId, chapterId) : undefined,
      ),
    )
    .orderBy(asc(pages.order), asc(panels.order));
  const withArt = rows.filter((r) => r.art);
  // Current: a check of the artwork the panel shows now, that also found faces (checks before faces existed don't).
  const current = (r: (typeof rows)[number]) => {
    const qa = r.qa as { assetId?: string; stale?: boolean; faces?: unknown[] } | null;
    return Boolean(qa && !qa.stale && qa.assetId === r.art && Array.isArray(qa.faces));
  };
  const inFlight = new Set(
    withArt.length
      ? (
          await deps.db
            .select({ id: generationJobs.targetId })
            .from(generationJobs)
            .where(
              and(
                eq(generationJobs.kind, "panel_check"),
                inArray(
                  generationJobs.targetId,
                  withArt.map((r) => r.id),
                ),
                inArray(generationJobs.status, ["queued", "processing", "submitted"]),
              ),
            )
        ).map((r) => r.id)
      : [],
  );
  const eligible = withArt.filter((r) => !inFlight.has(r.id) && (!input.onlyUnchecked || !current(r)));
  if (eligible.length > MAX_BULK_CHECKS) throw badRequest(`Check at most ${MAX_BULK_CHECKS} panels at a time.`);
  const choice = await checkChoice(c, project, input.ai);
  const run = await textRun(c, choice ?? null);
  assertBatchable(c, input.batch, run.provider);
  const rate = await deps.usage.rateFor(run.provider, input.batch ? batchModel(run.model) : run.model);
  // One small image plus the cast list in, a short JSON verdict out.
  const perCheck = rate
    ? estimateCostUsd(
        {
          textInputTokens: 1800,
          cachedInputTokens: 0,
          textOutputTokens: 300,
          imageInputTokens: 0,
          imageOutputTokens: 0,
          images: 0,
        },
        rate,
      )
    : null;
  const estimate = {
    count: eligible.length,
    total: rows.length,
    skippedReasons: {
      noArtwork: rows.length - withArt.length,
      inProgress: inFlight.size,
      alreadyChecked: withArt.filter((r) => !inFlight.has(r.id) && input.onlyUnchecked && current(r)).length,
    },
    estimatedUsd: perCheck === null ? null : perCheck * eligible.length,
    provider: { provider: run.provider, model: run.model },
    batch: input.batch,
  };
  if (!input.confirm)
    return c.json({ confirmRequired: true, ...estimate, budget: await projectBudget(deps.db, project.id) });
  await assertBudget(c, project.id, estimate.estimatedUsd ?? 0);
  if (!eligible.length) return c.json({ batchId: null, jobs: [], ...estimate });
  const batchId = crypto.randomUUID();
  const jobs = await deps.db.transaction(async (tx) => {
    const out = [];
    for (const r of eligible)
      out.push(
        await createCheckJob(deps, tx, {
          projectId: project.id,
          userId: user(c).id,
          panelId: r.id,
          assetId: r.art!,
          run,
          batch: input.batch,
          batchId,
          priority: pageId ? PRIORITY.page : PRIORITY.chapter,
        }),
      );
    return out;
  });
  if (input.batch) await queueTextBatchSubmit(c, { projectId: project.id, batchId, ai: choice ?? null });
  await deps.jobs.kick();
  await recordAudit(deps.db, {
    userId: user(c).id,
    projectId: project.id,
    action: "panel_check.bulk",
    metadata: { count: jobs.length, scope: input.scope, batch: input.batch },
    requestId: c.get("requestId"),
  });
  return c.json({ batchId, jobs: jobs.map((j) => ({ id: j.id, panelId: j.targetId })), ...estimate }, 202);
});
