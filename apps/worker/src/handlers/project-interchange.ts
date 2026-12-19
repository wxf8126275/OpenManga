import {
  and,
  asc,
  assets,
  bibleFacts,
  chapters,
  characterAliases,
  characterOutfits,
  characterStates,
  characters,
  characterVersions,
  desc,
  dialogueLines,
  eq,
  inArray,
  isNull,
  locations,
  locationVersions,
  narrationLines,
  narrationSegments,
  outfitAssignments,
  pages,
  panelSpecs,
  panels,
  projectStyles,
  type projects,
  props,
  propVersions,
  referenceAssets,
  scenes,
  soundEffects,
  sql,
  storyBeats,
  storyRevisions,
  stylePresets,
} from "@openmanga/db";
import { extForMime } from "@openmanga/image-utils";
import { UnrecoverableError } from "@openmanga/queue";
import { ProjectInterchange as InterchangeSchema, type ProjectInterchange } from "@openmanga/schemas";
import type { WorkerDeps } from "../context.ts";
import type { ZipWriter } from "../lib/zip.ts";
import { safeName } from "./export-types.ts";

/** Stable interchange document (schemaVersion 1). Never raw DB rows; assets referenced by manifest id. */
export async function buildInterchange(
  deps: WorkerDeps,
  project: typeof projects.$inferSelect,
  includeAssetFiles: boolean,
  progress?: (p: number) => Promise<void>,
  /** Asset and story files are streamed into this archive when given. */
  zip?: ZipWriter,
) {
  const db = deps.db;
  const manifest: ProjectInterchange["assets"] = {};
  const assetRef = async (assetId: string | null, folder: string): Promise<string | null> => {
    if (!assetId) return null;
    // Full id, not a prefix: a collision here would alias one panel's artwork onto another and still pass the
    // manifest checksum, because the checksum belongs to whichever asset won.
    const key = `asset-${assetId}`;
    if (manifest[key]) return key;
    const [a] = await db.select().from(assets).where(eq(assets.id, assetId));
    if (!a || a.deletedAt) return null;
    const path = `${folder}/${key}.${extForMime(a.mimeType)}`;
    manifest[key] = {
      path,
      type: a.type,
      mimeType: a.mimeType,
      width: a.width,
      height: a.height,
      sha256: a.sha256,
      status: a.status,
      metadata: {},
    };
    if (includeAssetFiles && zip) {
      // Failing beats writing a zero-byte entry: that ships a package whose images are empty but which imports
      // "successfully", with the loss showing up only as a missing-files warning at the other end.
      const data = await deps.assets.read(a);
      if (!data.length) throw new UnrecoverableError(`Asset ${a.id} (${a.type}) is missing from storage`);
      await zip.add(path, data);
    }
    return key;
  };
  const refsFor = async (
    col: "characterVersionId" | "locationVersionId" | "propVersionId" | "projectStyleId",
    versionId: string,
    folder: string,
  ) => {
    const rows = await db
      .select()
      .from(referenceAssets)
      .where(and(eq(referenceAssets[col], versionId), sql`${referenceAssets.status} <> 'superseded'`))
      // Creation order, id as tiebreak: two exports of the same project must be byte-identical (invariant 7).
      .orderBy(asc(referenceAssets.createdAt), asc(referenceAssets.id));
    const out = [];
    for (const r of rows) {
      const asset = await assetRef(r.assetId, folder);
      if (asset)
        out.push({
          kind: r.kind,
          asset,
          isPrimary: r.isPrimary,
          status: r.status,
          outfit: r.outfitId ? `o-${r.outfitId}` : null,
        });
    }
    return out;
  };

  const revs = await db
    .select()
    .from(storyRevisions)
    .where(eq(storyRevisions.projectId, project.id))
    .orderBy(asc(storyRevisions.revisionNumber));
  for (const r of revs)
    await zip?.add(
      `story/revision_${String(r.revisionNumber).padStart(3, "0")}.txt`,
      new TextEncoder().encode(r.content),
    );

  const [style] = project.currentStyleId
    ? await db
        .select({ s: projectStyles, p: stylePresets })
        .from(projectStyles)
        .leftJoin(stylePresets, eq(stylePresets.id, projectStyles.stylePresetId))
        .where(eq(projectStyles.id, project.currentStyleId))
    : [];

  const chars = await db
    .select()
    .from(characters)
    .where(and(eq(characters.projectId, project.id), isNull(characters.deletedAt)))
    .orderBy(asc(characters.createdAt), asc(characters.id));
  const characterDocs: ProjectInterchange["characters"] = [];
  for (const c of chars) {
    const versions = await db
      .select()
      .from(characterVersions)
      .where(eq(characterVersions.characterId, c.id))
      .orderBy(asc(characterVersions.versionNumber));
    const aliases = await db
      .select()
      .from(characterAliases)
      .where(eq(characterAliases.characterId, c.id))
      .orderBy(asc(characterAliases.alias));
    const outfits = await db
      .select()
      .from(characterOutfits)
      .where(eq(characterOutfits.characterId, c.id))
      .orderBy(asc(characterOutfits.createdAt), asc(characterOutfits.id));
    const vdocs = [];
    for (const v of versions)
      vdocs.push({
        ref: `cv-${v.id}`,
        versionNumber: v.versionNumber,
        status: v.status,
        description: v.description,
        immutableTraits: v.immutableTraits,
        references: await refsFor("characterVersionId", v.id, `characters/${safeName(c.name)}`),
      });
    characterDocs.push({
      ref: `c-${c.id}`,
      name: c.name,
      role: c.role,
      aliases: aliases.map((a) => a.alias),
      outfits: outfits.map((o) => ({
        ref: `o-${o.id}`,
        name: o.name,
        description: o.description,
        isDefault: o.isDefault,
        characterVersion: o.characterVersionId ? `cv-${o.characterVersionId}` : null,
      })),
      currentVersion: c.currentVersionId ? `cv-${c.currentVersionId}` : null,
      versions: vdocs,
    });
  }
  await progress?.(0.15);

  const locs = await db
    .select()
    .from(locations)
    .where(and(eq(locations.projectId, project.id), isNull(locations.deletedAt)))
    .orderBy(asc(locations.createdAt), asc(locations.id));
  const locationDocs: ProjectInterchange["locations"] = [];
  for (const l of locs) {
    const versions = await db
      .select()
      .from(locationVersions)
      .where(eq(locationVersions.locationId, l.id))
      .orderBy(asc(locationVersions.versionNumber));
    const vdocs = [];
    for (const v of versions)
      vdocs.push({
        ref: `lv-${v.id}`,
        versionNumber: v.versionNumber,
        status: v.status,
        description: v.description,
        immutableTraits: v.description.immutableTraits,
        references: await refsFor("locationVersionId", v.id, `locations/${safeName(l.name)}`),
      });
    locationDocs.push({
      ref: `l-${l.id}`,
      name: l.name,
      currentVersion: l.currentVersionId ? `lv-${l.currentVersionId}` : null,
      versions: vdocs,
    });
  }
  const prs = await db
    .select()
    .from(props)
    .where(and(eq(props.projectId, project.id), isNull(props.deletedAt)))
    .orderBy(asc(props.createdAt), asc(props.id));
  const propDocs: ProjectInterchange["props"] = [];
  for (const p of prs) {
    const versions = await db
      .select()
      .from(propVersions)
      .where(eq(propVersions.propId, p.id))
      .orderBy(asc(propVersions.versionNumber));
    const vdocs = [];
    for (const v of versions)
      vdocs.push({
        ref: `pv-${v.id}`,
        versionNumber: v.versionNumber,
        status: v.status,
        description: v.description,
        immutableTraits: v.description.immutableTraits,
        references: await refsFor("propVersionId", v.id, `props/${safeName(p.name)}`),
      });
    propDocs.push({
      ref: `p-${p.id}`,
      name: p.name,
      currentVersion: p.currentVersionId ? `pv-${p.currentVersionId}` : null,
      versions: vdocs,
    });
  }
  await progress?.(0.25);

  const chapterDocs: ProjectInterchange["chapters"] = [];
  const chs = await db.select().from(chapters).where(eq(chapters.projectId, project.id)).orderBy(asc(chapters.order));
  for (const ch of chs) {
    const sc = await db.select().from(scenes).where(eq(scenes.chapterId, ch.id)).orderBy(asc(scenes.order));
    const beats = sc.length
      ? await db
          .select()
          .from(storyBeats)
          .where(
            inArray(
              storyBeats.sceneId,
              sc.map((s) => s.id),
            ),
          )
          .orderBy(asc(storyBeats.order))
      : [];
    const pgs = await db.select().from(pages).where(eq(pages.chapterId, ch.id)).orderBy(asc(pages.order));
    const pageDocs = [];
    for (const pg of pgs) {
      const pns = await db.select().from(panels).where(eq(panels.pageId, pg.id)).orderBy(asc(panels.order));
      const panelDocs = [];
      for (const pn of pns) {
        const [spec] = await db
          .select()
          .from(panelSpecs)
          .where(eq(panelSpecs.panelId, pn.id))
          .orderBy(desc(panelSpecs.versionNumber))
          .limit(1);
        const history = await db
          .select({ id: assets.id })
          .from(assets)
          .where(
            and(
              eq(assets.projectId, project.id),
              eq(assets.type, "panel_art"),
              isNull(assets.deletedAt),
              sql`${assets.metadata}->>'panelId' = ${pn.id}`,
            ),
          )
          .orderBy(asc(assets.createdAt), asc(assets.id));
        const artworkHistory: string[] = [];
        for (const h of history) {
          const r = await assetRef(h.id, "panels");
          if (r) artworkHistory.push(r);
        }
        const dl = await db
          .select()
          .from(dialogueLines)
          .where(eq(dialogueLines.panelId, pn.id))
          .orderBy(asc(dialogueLines.order));
        const sf = await db
          .select()
          .from(soundEffects)
          .where(eq(soundEffects.panelId, pn.id))
          .orderBy(asc(soundEffects.createdAt), asc(soundEffects.id));
        const worn = await db
          .select()
          .from(outfitAssignments)
          .where(eq(outfitAssignments.panelId, pn.id))
          .orderBy(asc(outfitAssignments.createdAt), asc(outfitAssignments.id));
        const guideAsset = await assetRef(pn.guide?.assetId ?? null, "guides");
        panelDocs.push({
          ref: `pn-${pn.id}`,
          order: pn.order,
          frame: pn.frame,
          imageTransform: pn.imageTransform,
          shotType: pn.shotType,
          cameraAngle: pn.cameraAngle,
          storyBeat: pn.storyBeat,
          location: pn.locationVersionId ? `lv-${pn.locationVersionId}` : null,
          characters: pn.characterVersionIds.map((v) => `cv-${v}`),
          props: pn.propVersionIds.map((v) => `pv-${v}`),
          approvalStatus: pn.approvalStatus,
          spec: spec?.spec ?? null,
          promptOverride: pn.promptOverride,
          artwork: await assetRef(pn.activeArtworkAssetId, "panels"),
          artworkHistory,
          dialogue: dl.map((d) => ({
            speaker: d.characterId ? `c-${d.characterId}` : null,
            text: d.text,
            bubble: d.bubble,
          })),
          sfx: sf.map((s) => ({ text: s.text, style: s.style })),
          // Speakers as character refs, like dialogue lines, so they resolve to the imported characters.
          plannedLettering: pn.plannedLettering && {
            ...pn.plannedLettering,
            dialogue: pn.plannedLettering.dialogue.map((d) => ({
              ...d,
              speakerId: d.speakerId ? `c-${d.speakerId}` : null,
            })),
          },
          outfits: worn.map((w) => ({ character: `c-${w.characterId}`, outfit: `o-${w.outfitId}`, scope: w.scope })),
          video: pn.video ?? null,
          guide:
            guideAsset && pn.guide
              ? { asset: guideAsset, strength: pn.guide.strength, pose: pn.guide.pose ?? "" }
              : null,
        });
      }
      pageDocs.push({
        ref: `pg-${pg.id}`,
        order: pg.order,
        scene: pg.sceneId ? `s-${pg.sceneId}` : null,
        layoutTemplate: pg.layoutTemplate,
        width: pg.width,
        height: pg.height,
        purpose: pg.purpose,
        status: pg.status,
        readingDirection: pg.readingDirection,
        panels: panelDocs,
      });
    }
    const lines = await db
      .select()
      .from(narrationLines)
      .where(eq(narrationLines.chapterId, ch.id))
      .orderBy(asc(narrationLines.order));
    const narration = [];
    for (const l of lines) {
      const segs = await db
        .select()
        .from(narrationSegments)
        .where(eq(narrationSegments.narrationLineId, l.id))
        .orderBy(asc(narrationSegments.order));
      const segDocs = [];
      for (const s of segs)
        segDocs.push({
          text: s.text,
          voice: s.voice,
          speed: s.speed,
          pauseAfterMs: s.pauseAfterMs,
          audio: await assetRef(s.activeAudioAssetId, "audio"),
        });
      narration.push({
        language: l.language,
        text: l.text,
        panel: l.panelId ? `pn-${l.panelId}` : null,
        showOnPage: l.showOnPage,
        box: l.box,
        video: l.video && { ...l.video, untilPanelId: l.video.untilPanelId && `pn-${l.video.untilPanelId}` },
        segments: segDocs,
      });
    }
    chapterDocs.push({
      ref: `ch-${ch.id}`,
      order: ch.order,
      title: ch.title,
      summary: ch.summary,
      memory: {
        openingState: ch.openingState,
        closingState: ch.closingState,
        characterStateChanges: ch.characterStateChanges,
        locationStateChanges: ch.locationStateChanges,
        revealedFacts: ch.revealedFacts,
        sourceExcerpt: ch.sourceExcerpt,
      },
      scenes: sc.map((s) => ({
        ref: `s-${s.id}`,
        order: s.order,
        title: s.title,
        summary: s.summary,
        location: s.locationId ? `l-${s.locationId}` : null,
        details: {
          time: s.time,
          weather: s.weather,
          purpose: s.purpose,
          opening: s.opening,
          progression: s.progression,
          climax: s.climax,
          ending: s.ending,
          continuityNotes: s.continuityNotes,
          initialState: s.initialState,
          finalState: s.finalState,
          continuityDeltas: s.continuityDeltas,
          characters: s.characterIds.map((c) => `c-${c}`),
        },
        beats: beats.filter((b) => b.sceneId === s.id).map((b) => b.description),
      })),
      pages: pageDocs,
      narration,
    });
  }
  await progress?.(0.45);

  const styleRefs: string[] = [];
  if (style) for (const r of await refsFor("projectStyleId", style.s.id, "style")) styleRefs.push(r.asset);

  const ref = (prefix: string, id: string | null) => (id ? `${prefix}-${id}` : null);
  const facts = await db
    .select()
    .from(bibleFacts)
    .where(eq(bibleFacts.projectId, project.id))
    .orderBy(asc(bibleFacts.createdAt));
  const states = await db
    .select()
    .from(characterStates)
    .where(eq(characterStates.projectId, project.id))
    .orderBy(asc(characterStates.createdAt));
  const exportedCharacters = new Set(chars.map((c) => c.id));
  const doc: ProjectInterchange = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    project: {
      title: project.title,
      description: project.description,
      projectType: project.projectType,
      language: project.language,
      readingDirection: project.readingDirection,
      colorMode: project.colorMode,
      settings: project.settings,
      cover: await assetRef(project.coverAssetId, "exports"),
      videoLogo: await assetRef(project.settings.video?.watermark?.assetId ?? null, "exports"),
    },
    style: style
      ? {
          presetKey: style.p?.key ?? null,
          customDescription: style.s.customDescription,
          definition: style.p?.definition ?? {
            summary: "",
            lineTreatment: "",
            colorPolicy: "",
            shading: "",
            detailLevel: "",
            faceRendering: "",
            backgroundRendering: "",
            motionEffects: "",
            contrast: "",
            screenTones: "",
            lighting: "",
            exclusions: [],
          },
          references: styleRefs,
        }
      : null,
    storyRevisions: revs.map((r) => ({
      revisionNumber: r.revisionNumber,
      source: r.source,
      inputKind: r.inputKind,
      title: r.title,
      content: r.content,
      createdAt: r.createdAt.toISOString(),
      lockedAt: r.lockedAt?.toISOString() ?? null,
    })),
    characters: characterDocs,
    locations: locationDocs,
    props: propDocs,
    chapters: chapterDocs,
    bible: {
      facts: facts.map((f) => ({
        kind: f.kind,
        subject: f.subject,
        text: f.text,
        fixed: f.fixed,
        visual: f.visual,
        fromChapter: ref("ch", f.fromChapterId),
        untilChapter: ref("ch", f.untilChapterId),
      })),
      states: states
        .filter((s) => exportedCharacters.has(s.characterId))
        .map((s) => ({
          character: `c-${s.characterId}`,
          kind: s.kind,
          text: s.text,
          chapter: ref("ch", s.chapterId),
          sceneNumber: s.sceneNumber,
          untilChapter: ref("ch", s.untilChapterId),
          outfit: ref("o", s.outfitId),
        })),
    },
    assets: manifest,
  };
  InterchangeSchema.parse(doc);
  return { doc };
}
