/**
 * One set of templates per language, so a job picks its prompts in one place: the English originals, or the Chinese
 * versions in templates-zh.ts. The two sets always carry the same template names; a name with no Chinese version
 * yet keeps the English template, so a Chinese project never runs without a prompt.
 */

import {
  characterReferenceV1,
  coverageSheetV1,
  coverV1,
  locationReferenceV1,
  panelClipV1,
  panelEditV1,
  panelGenerationV1,
  propReferenceV1,
  styleReferenceV1,
  thumbnailV1,
} from "./image-templates.ts";
import { IMAGE_TEMPLATES_ZH } from "./image-templates-zh.ts";
import type { TemplateLocale } from "./locale.ts";
import { pickLocale, pickTemplate } from "./locale.ts";
import {
  adScriptV1,
  bibleExtractV1,
  chapterOutlineV3,
  chapterPlanningV7,
  continuityCheckV1,
  imageDescribeV1,
  letteringTranslateV1,
  narrationFixV1,
  narrationLintV1,
  narrationRetimeV1,
  narrationV6,
  panelCheckV1,
  panelPromptsV5,
  planningTemplates,
  scenePagesV3,
  sceneShotsV3,
  sceneStripV3,
  shotOutlineV3,
  shotPlanningV4,
  socialCopyV2,
  storyAnalysisV3,
  storyCoverageV1,
  storyRewriteV1,
  stripOutlineV3,
  stripPlanningV3,
  timelineExtractV1,
  videoEditV1,
  youtubePackageV2,
} from "./templates.ts";
import { TEXT_TEMPLATES_ZH } from "./templates-zh.ts";

export type TemplateSet = {
  storyAnalysis: typeof storyAnalysisV3;
  chapterPlanning: typeof chapterPlanningV7;
  shotPlanning: typeof shotPlanningV4;
  stripPlanning: typeof stripPlanningV3;
  chapterOutline: typeof chapterOutlineV3;
  shotOutline: typeof shotOutlineV3;
  stripOutline: typeof stripOutlineV3;
  scenePages: typeof scenePagesV3;
  sceneShots: typeof sceneShotsV3;
  sceneStrip: typeof sceneStripV3;
  panelPrompts: typeof panelPromptsV5;
  narration: typeof narrationV6;
  panelCheck: typeof panelCheckV1;
  storyRewrite: typeof storyRewriteV1;
  adScript: typeof adScriptV1;
  narrationRetime: typeof narrationRetimeV1;
  videoEdit: typeof videoEditV1;
  socialCopy: typeof socialCopyV2;
  youtubePackage: typeof youtubePackageV2;
  bibleExtract: typeof bibleExtractV1;
  timelineExtract: typeof timelineExtractV1;
  letteringTranslate: typeof letteringTranslateV1;
  continuityCheck: typeof continuityCheckV1;
  narrationLint: typeof narrationLintV1;
  narrationFix: typeof narrationFixV1;
  storyCoverage: typeof storyCoverageV1;
  imageDescribe: typeof imageDescribeV1;
};

const EN: TemplateSet = {
  storyAnalysis: storyAnalysisV3,
  chapterPlanning: chapterPlanningV7,
  shotPlanning: shotPlanningV4,
  stripPlanning: stripPlanningV3,
  chapterOutline: chapterOutlineV3,
  shotOutline: shotOutlineV3,
  stripOutline: stripOutlineV3,
  scenePages: scenePagesV3,
  sceneShots: sceneShotsV3,
  sceneStrip: sceneStripV3,
  panelPrompts: panelPromptsV5,
  narration: narrationV6,
  panelCheck: panelCheckV1,
  storyRewrite: storyRewriteV1,
  adScript: adScriptV1,
  narrationRetime: narrationRetimeV1,
  videoEdit: videoEditV1,
  socialCopy: socialCopyV2,
  youtubePackage: youtubePackageV2,
  bibleExtract: bibleExtractV1,
  timelineExtract: timelineExtractV1,
  letteringTranslate: letteringTranslateV1,
  continuityCheck: continuityCheckV1,
  narrationLint: narrationLintV1,
  narrationFix: narrationFixV1,
  storyCoverage: storyCoverageV1,
  imageDescribe: imageDescribeV1,
};

/** The Chinese set, built by name from the registered Chinese templates so a missing one falls back to English. */
const ZH_BY_NAME = new Map(TEXT_TEMPLATES_ZH.map((t) => [t.name, t]));

function zhFor<T extends { name: string; locale?: TemplateLocale }>(en: T): T {
  const zh = ZH_BY_NAME.get(en.name) as T | undefined;
  return pickTemplate(en, zh, "zh");
}

const ZH: TemplateSet = Object.fromEntries(
  Object.entries(EN).map(([key, en]) => [key, zhFor(en as { name: string; locale?: TemplateLocale })]),
) as TemplateSet;

/** Every prompt a project's text jobs run with, in the project's language. */
export function templatesFor(language: string | null | undefined): TemplateSet {
  return pickLocale(language) === "zh" ? ZH : EN;
}

export { planningTemplates };

/** The image prompts, by language. Same name in each set; a name with no Chinese version keeps the English one. */
export type ImageTemplateSet = {
  characterReference: typeof characterReferenceV1;
  locationReference: typeof locationReferenceV1;
  propReference: typeof propReferenceV1;
  styleReference: typeof styleReferenceV1;
  panelGeneration: typeof panelGenerationV1;
  coverageSheet: typeof coverageSheetV1;
  panelClip: typeof panelClipV1;
  panelEdit: typeof panelEditV1;
  cover: typeof coverV1;
  thumbnail: typeof thumbnailV1;
};

const EN_IMAGES: ImageTemplateSet = {
  characterReference: characterReferenceV1,
  locationReference: locationReferenceV1,
  propReference: propReferenceV1,
  styleReference: styleReferenceV1,
  panelGeneration: panelGenerationV1,
  coverageSheet: coverageSheetV1,
  panelClip: panelClipV1,
  panelEdit: panelEditV1,
  cover: coverV1,
  thumbnail: thumbnailV1,
};

const ZH_IMAGES_BY_NAME = new Map(IMAGE_TEMPLATES_ZH.map((t) => [t.name, t]));

const ZH_IMAGES: ImageTemplateSet = Object.fromEntries(
  Object.entries(EN_IMAGES).map(([key, en]) => {
    const zh = ZH_IMAGES_BY_NAME.get((en as { name: string }).name) as typeof en | undefined;
    return [key, pickTemplate(en, zh, "zh")];
  }),
) as ImageTemplateSet;

/** Every image prompt a project's generation jobs run with, in the project's language. */
export function imageTemplatesFor(language: string | null | undefined): ImageTemplateSet {
  return pickLocale(language) === "zh" ? ZH_IMAGES : EN_IMAGES;
}
