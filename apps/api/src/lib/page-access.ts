import {
  and,
  assets,
  characters,
  type Database,
  type DbOrTx,
  desc,
  eq,
  generationJobs,
  isNull,
  pages,
  panels,
  scenes,
  sql,
} from "@openmanga/db";
import { PanelSpec } from "@openmanga/schemas";
import { entityAccess, type projectAccess } from "./access.ts";
import { badRequest, conflict, notFound } from "./http.ts";

export const emptySpec = (beat = ""): PanelSpec =>
  PanelSpec.parse({ beat: beat || "New panel", shotType: "medium", cameraAngle: "eye-level" });

/**
 * Ids a request names must belong where it says: a panel on this page, a character or scene of this project. A foreign
 * id would pull another project's text into prompts, alt text and exports, and push this one's into theirs.
 */
export async function checkRefs(
  db: DbOrTx,
  scope: { projectId: string; pageId?: string },
  ids: { panelId?: string | null; characterId?: string | null; sceneId?: string | null },
) {
  if (ids.panelId) {
    const [p] = await db
      .select({ id: panels.id })
      .from(panels)
      .where(
        and(
          eq(panels.id, ids.panelId),
          scope.pageId ? eq(panels.pageId, scope.pageId) : eq(panels.projectId, scope.projectId),
        ),
      );
    if (!p) throw badRequest("That panel is not on this page");
  }
  if (ids.characterId) {
    const [ch] = await db
      .select({ id: characters.id })
      .from(characters)
      .where(and(eq(characters.id, ids.characterId), eq(characters.projectId, scope.projectId)));
    if (!ch) throw badRequest("That character is not in this project");
  }
  if (ids.sceneId) {
    const [sc] = await db
      .select({ id: scenes.id })
      .from(scenes)
      .where(and(eq(scenes.id, ids.sceneId), eq(scenes.projectId, scope.projectId)));
    if (!sc) throw badRequest("That scene is not in this project");
  }
}

export async function loadPageProject(
  c: Parameters<typeof projectAccess>[0],
  pageId: string,
  action: "read" | "write" | "generate",
) {
  const project = await entityAccess(c, "page", pageId, action);
  const [page] = await c.get("deps").db.select().from(pages).where(eq(pages.id, pageId));
  if (!page) throw notFound("Page");
  return { project, page };
}

/**
 * Locked work is final for editors: only the owner takes it back out of `locked` (superseding it is still open). A
 * status-only PATCH used to let any editor reopen a locked page or panel and then edit what had been frozen.
 */
export const reopens = (from: string, to: string | undefined) =>
  from === "locked" && to !== undefined && to !== "locked" && to !== "superseded";

/** Lettering on a locked page is final, as the document save and the bulk lettering passes already enforce. */
export async function assertPageOpen(db: DbOrTx, pageId: string) {
  const [pg] = await db.select({ status: pages.status }).from(pages).where(eq(pages.id, pageId));
  if (pg?.status === "locked") throw conflict("Page is locked");
}

export async function loadPanel(
  c: Parameters<typeof projectAccess>[0],
  panelId: string,
  action: "read" | "write" | "generate" | "delete",
) {
  const project = await entityAccess(c, "panel", panelId, action);
  const [row] = await c
    .get("deps")
    .db.select({ panel: panels, page: pages })
    .from(panels)
    .innerJoin(pages, eq(pages.id, panels.pageId))
    .where(eq(panels.id, panelId));
  if (!row) throw notFound("Panel");
  return { project, ...row };
}

export async function artworkVersions(db: Database, panelId: string, projectId: string) {
  const rows = await db
    .select({
      asset: assets,
      jobKind: generationJobs.kind,
      jobId: generationJobs.id,
      operation: sql<string | null>`coalesce(${generationJobs.parameters}->>'operation', ${assets.metadata}->>'tool')`,
      prompt: generationJobs.compiledPrompt,
    })
    .from(assets)
    .leftJoin(generationJobs, eq(generationJobs.id, assets.generationJobId))
    .where(
      and(
        eq(assets.projectId, projectId),
        eq(assets.type, "panel_art"),
        isNull(assets.deletedAt),
        sql`${assets.metadata}->>'panelId' = ${panelId}`,
      ),
    )
    .orderBy(desc(assets.createdAt));
  return rows.map((r, i) => ({
    versionNumber: rows.length - i,
    assetId: r.asset.id,
    width: r.asset.width,
    height: r.asset.height,
    parentAssetId: r.asset.parentAssetId,
    createdAt: r.asset.createdAt,
    status: r.asset.status,
    generationJobId: r.jobId,
    kind: r.jobKind,
    operation: r.operation,
    cancelled: r.asset.metadata.cancelled === true,
  }));
}

export const lockPage = (tx: DbOrTx, pageId: string) =>
  tx.select({ id: pages.id }).from(pages).where(eq(pages.id, pageId)).for("update");

export const GUIDE_ASSET_TYPES = [
  "source_image",
  "panel_art",
  "character_reference",
  "location_reference",
  "prop_reference",
  "style_reference",
  "cover",
] as const;
