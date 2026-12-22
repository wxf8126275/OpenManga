/**
 * Chinese versions of the image prompts. Same inputs and the same reference-image rules as the English templates, with
 * the wording a Chinese project should send. Each keeps its English template's `name` and takes the next `version`,
 * and carries `locale: "zh"`; the planner picks by the project's language.
 */
import type { CharacterBible } from "@openmanga/schemas";
import type {
  CharacterReferenceInput,
  CoverInput,
  ImageTemplate,
  LocationReferenceInput,
  PanelClipInput,
  PanelEditInput,
  PanelPromptInput,
  PropReferenceInput,
  StyleContext,
  StyleReferenceInput,
  ThumbnailInput,
} from "./image-templates.ts";

const clean = (s: string | undefined | null) => (s ?? "").replace(/\s+/g, " ").trim();
const line = (label: string, v: string | undefined | null) => (clean(v) ? `${label}：${clean(v)}` : "");
const section = (title: string, lines: (string | false | null | undefined)[]) => {
  const body = lines.filter((l): l is string => typeof l === "string" && l.trim() !== "").join("\n");
  return body ? `${title}：\n${body}` : "";
};
const join = (sections: string[]) => sections.filter(Boolean).join("\n\n");

const FORMAT_DIRECTIVES_ZH: Record<string, string> = {
  manga: "格式：日式漫画页面——富有表现力的墨线、适合网点的明暗层次、从右到左的构图。",
  manhwa: "格式：韩式漫画——精致的数字渲染、柔和的渐变、电影感构图。",
  webtoon: "格式：竖向滚动条漫——简单易读、在手机上清晰的构图，留有充足负空间。",
  comic: "格式：美式漫画——粗犷的墨线、饱和的平涂、动态角度。",
  illustrated_story: "格式：绘本插画——绘画感、柔和的边缘、平静的构图。",
};

const projectTypeLabelZh: Record<string, string> = {
  manga: "日式漫画",
  manhwa: "韩式漫画",
  webtoon: "竖屏条漫",
  comic: "美式漫画",
  illustrated_story: "绘本插画",
};

const kindLabel = (s: StyleContext) =>
  s.definition?.photoreal ? "写实电影" : (projectTypeLabelZh[s.projectType] ?? "漫画");

const PHOTOREAL_FORMAT_ZH =
  "格式：写实电影摄影——真实的人、真实的材质与光线，以电影摄影机拍摄。不是绘画、插画、动画或 3D 渲染。";

const MONOCHROME_WORDING =
  /black\s*(and|&)\s*white|monochrome|grey\s*tones|gray\s*tones|screentone|halftone|no colou?r/i;

const colorDirective = (s: StyleContext) =>
  s.definition?.photoreal && !/full colou?r/i.test(s.colorDirective)
    ? "黑白照片：自然的灰色调，没有墨线，没有网点。"
    : s.colorDirective;

/** 项目美术方向：与英文版同构。 */
export function styleSectionZh(s: StyleContext) {
  const d = s.definition;
  const colorful = /full colou?r/i.test(s.colorDirective);
  const colorPolicy = d && (colorful && MONOCHROME_WORDING.test(d.colorPolicy) ? "" : d.colorPolicy);
  const screenTones = d && (colorful ? "" : d.screenTones);
  return section("项目美术方向", [
    s.presetName ? `风格预设：${s.presetName}。${clean(d?.summary)}` : clean(d?.summary),
    d && line("线条", d.lineTreatment),
    d && line("颜色", colorPolicy),
    d && line("明暗", d.shading),
    d && line("细节", d.detailLevel),
    d && line("面部", d.faceRendering),
    d && line("背景", d.backgroundRendering),
    d && line("动态效果", d.motionEffects),
    d && line("对比度", d.contrast),
    d && line("网点", screenTones),
    d && line("光线风格", d.lighting),
    d?.exclusions?.length ? `避免：${d.exclusions.map(clean).filter(Boolean).join("；")}。` : "",
    d?.photoreal ? PHOTOREAL_FORMAT_ZH : (FORMAT_DIRECTIVES_ZH[s.projectType] ?? ""),
    clean(s.customDescription) && `项目专属风格：${clean(s.customDescription)}`,
    colorDirective(s),
    s.hasStyleReference ? `匹配参考图 ${s.hasStyleReference} 的渲染风格（只取风格，不取内容）。` : "",
  ]);
}

/** 角色外观：字段名中文化，值保持原样（它们描述了画面）。 */
export function characterAppearanceZh(name: string, b: CharacterBible, immutable: string[]) {
  return [
    line("性别呈现", [b.genderPresentation, b.ageRange].filter(Boolean).join("，")),
    line("身高/体型", [b.height, b.build].filter(Boolean).join("，")),
    line("脸型", [b.faceShape, b.skinTone && `${b.skinTone}肤色`].filter(Boolean).join("，")),
    line("眼睛", [b.eyes, b.eyebrows && `眉毛：${b.eyebrows}`].filter(Boolean).join("；")),
    line("鼻子/嘴", [b.nose, b.mouth].filter(Boolean).join("；")),
    line("头发", b.hair),
    line("胡须", b.facialHair),
    b.distinctiveFeatures.length ? line("显著特征", b.distinctiveFeatures.join("；")) : "",
    immutable.length ? `${name} 永不改变：${immutable.join("；")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

const STRICT_BASE_ZH = [
  "不要文字。",
  "不要字幕。",
  "不要对话气泡或对白。",
  "不要字母或音效文字。",
  "不要水印。",
  "不要标志。",
  "屏幕、招牌、纸张和包装上不要出现可读文字（留空、模糊或转开）。",
];
const FULL_BLEED_ZH = "满版出血画面，从边到边：不要白边、色带、边框、画框、分镜线或黑边。";
const FINISH_ZH = "完成度高的干净渲染：解剖和手部正确，透视和比例一致，没有重复或融合的肢体。";

const refKindTextZh: Record<CharacterReferenceInput["kind"], string> = {
  portrait: "半身角色肖像，正面四分之三视角，中性表情，重点表现脸、发型、眼睛和面部特征",
  full_body: "全身角色参考，自然站姿，从头顶到鞋的整个人物，展示身高、比例、服装和装备",
  multi_angle: "同一个人物的角色转面图：正面、四分之三侧面、侧面和背面，等距排成一行，服装和比例完全一致",
  expression_sheet:
    "同一个人物头部的表情表：中性、开心、愤怒、悲伤、惊讶、坚定和恐惧，以干净的网格排列，发型与特征一致",
  outfit: "角色穿着指定服装的全身服装参考，自然站姿",
};

export const characterReferenceZhV6: ImageTemplate<CharacterReferenceInput> = {
  name: "character-reference",
  version: 6,
  kind: "image",
  locale: "zh",
  description: "全分辨率规范角色参考图。",
  body: "角色/目标、项目美术方向、角色、规范外观要求、服装、呈现、严格排除",
  compile(i) {
    const b = i.bible;
    return join([
      `为一部${kindLabel(i.style)}作品创作${refKindTextZh[i.kind]}。这是之后所有分镜都必须匹配的规范设计参考图。`,
      styleSectionZh(i.style),
      section("角色", [
        `${i.name}（${i.role}）。`,
        clean(b.summary),
        line("通过姿态表现的性格", b.visualMannerisms),
        line("默认表情", b.defaultExpression),
      ]),
      section("规范外观要求", [characterAppearanceZh(i.name, b, i.immutableTraits)]),
      section("服装", [
        i.outfit ? `${i.outfit.name}：${clean(i.outfit.description)}` : clean(b.wardrobe),
        b.accessories.length ? line("配饰", b.accessories.join("，")) : "",
        b.weapons.length ? line("武器", b.weapons.join("，")) : "",
        b.props.length ? line("随身道具", b.props.join("，")) : "",
      ]),
      section("呈现", [
        i.fromBaseline
          ? "参考图 1 是该角色已批准的设计。请精确复制同一个人——脸、头发、体型、肤色以及每一项不可变特征——只改变“服装”中描述的衣物。构图和中性呈现与参考图一致。"
          : "",
        "纯浅色中性背景铺满整个画布。",
        "均匀柔和的影棚灯光，使颜色、头发和面部特征清晰可读；脸上不要戏剧化的阴影。",
        "只出现一个角色，且完整在画面内（全身视图不要裁掉头、手或脚）。",
        "逐项匹配所有外观要求；这张图将定义之后所有分镜中的该角色。",
        FINISH_ZH,
        clean(i.extraInstruction),
      ]),
      section("严格排除", [
        ...STRICT_BASE_ZH,
        "不要姓名标签、色卡、箭头、标注或设定图注释。",
        "不要其他角色。",
        "不要杂乱的景物。",
      ]),
    ]);
  },
};

const locationKindZh = {
  location: {
    what: "广角定场环境参考图",
    presentation: ["平视广角镜头，展示整体布局，每个关键特征都清晰可见且可辨认。", FULL_BLEED_ZH],
  },
  location_panorama: {
    what: "全景环境参考图",
    presentation: [
      "一幅连续的全景视图，从空间一侧扫到另一侧，如同摄影机在平视高度原地转动，使每个区域（入口、窗户、家具、每一面墙）都在一张无缝图像中出现一次。",
      "广角，曲度最多适中；一整幅不间断的画面，绝不要分割成分格。",
      FULL_BLEED_ZH,
    ],
  },
  location_sheet: {
    what: "地点设定表",
    presentation: [
      "一张图分成 2x2 网格的四个等大分格，格间有细而干净的间隔。每格从不同方向平视展示同一空间（面向入口、面向对面墙、以及两侧墙面），使每个区域和关键特征至少在一格中出现。",
      "每一格的建筑、家具、配色和灯光完全一致。不要字幕、标签或编号。",
    ],
  },
} as const;

export const locationReferenceZhV7: ImageTemplate<LocationReferenceInput> = {
  name: "location-reference",
  version: 7,
  kind: "image",
  locale: "zh",
  description: "全分辨率规范地点/环境参考图，或该地点在故事时间中某一状态的参考图。",
  body: "角色/目标、项目美术方向、地点、状态（依据已批准设计的某一状态）、灯光、严格排除",
  compile(i) {
    const d = i.description;
    const k = locationKindZh[i.kind ?? "location"];
    return join([
      i.state
        ? `为一部${kindLabel(i.style)}作品创作“${i.name}”处于${clean(i.state.name)}时的${k.what}。它是这个常驻地点该状态的规范参考。`
        : `为一部${kindLabel(i.style)}作品创作“${i.name}”的${k.what}。它是这个常驻地点的规范设计参考。`,
      styleSectionZh(i.style),
      section("地点", [
        clean(d.summary),
        line("类型", d.kind),
        line("建筑", d.architecture),
        line("布局", d.layout),
        line("配色", d.palette),
        line("氛围", d.atmosphere),
        d.keyFeatures.length ? line("必须可见的关键特征", d.keyFeatures.join("；")) : "",
        d.immutableTraits.length ? line("永不改变", d.immutableTraits.join("；")) : "",
      ]),
      i.state
        ? section("状态", [
            `${clean(i.state.name)}：${clean(i.state.description)}`,
            i.fromBaseline
              ? "参考图 1 是该地点已批准的设计。保持其布局、建筑和每个关键特征可辨认，只改变该状态带来的变化。"
              : "保持布局和每个关键特征可辨认；只改变该状态带来的变化。",
          ])
        : "",
      section("灯光", [clean(d.lighting) || "清晰可读的光线。"]),
      section("呈现", ["不要人物。", ...k.presentation, FINISH_ZH, clean(i.extraInstruction)]),
      section("严格排除", [...STRICT_BASE_ZH, "不要其他地点或无关景物。"]),
    ]);
  },
};

const propKindZh = {
  prop: {
    what: "道具参考图",
    presentation: ["单个物件居中，从最具辨识度的角度以自然比例拍摄，背景干净中性。"],
  },
  prop_multi_angle: {
    what: "多角度道具参考图",
    presentation: [
      "一件物件的转面图：正面、四分之三、侧面和背面视图，等距排成一行，尺寸一致、光线一致。",
      "不要字幕、标签或编号。",
    ],
  },
} as const;

export const propReferenceZhV6: ImageTemplate<PropReferenceInput> = {
  name: "prop-reference",
  version: 6,
  kind: "image",
  locale: "zh",
  description: "全分辨率规范道具参考图（单个视图或从每个角度）。",
  body: "角色/目标、项目美术方向、道具、呈现、严格排除",
  compile(i) {
    const d = i.description;
    const k = propKindZh[i.kind ?? "prop"];
    return join([
      `为一部${kindLabel(i.style)}作品创作“${i.name}”的${k.what}。它是这个常驻道具的规范设计参考。`,
      styleSectionZh(i.style),
      section("道具", [
        clean(d.summary),
        line("类型", d.kind),
        line("材质", d.material),
        line("尺寸", d.size),
        line("颜色", d.colors),
        d.keyFeatures.length ? line("必须可见的关键特征", d.keyFeatures.join("；")) : "",
        d.immutableTraits.length ? line("永不改变", d.immutableTraits.join("；")) : "",
      ]),
      section("呈现", [
        ...k.presentation,
        "纯浅色中性背景。",
        "均匀柔和的影棚灯光。",
        FINISH_ZH,
        clean(i.extraInstruction),
      ]),
      section("严格排除", [...STRICT_BASE_ZH, "不要人物。", "不要其他物件。"]),
    ]);
  },
};

export const styleReferenceZhV6: ImageTemplate<StyleReferenceInput> = {
  name: "style-reference",
  version: 6,
  kind: "image",
  locale: "zh",
  description: "展示项目美术方向的风格探索图。",
  body: "角色/目标、项目美术方向、主体、严格排除",
  compile(i) {
    return join([
      `创作一张能清楚展示以下美术方向的风格参考图，用于一部${kindLabel(i.style)}作品。`,
      styleSectionZh(i.style),
      section("主体", [clean(i.subject) || "一个人物站在简单的环境中，展示线条、颜色和明暗处理方式。"]),
      section("呈现", [FULL_BLEED_ZH, FINISH_ZH]),
      section("严格排除", STRICT_BASE_ZH),
    ]);
  },
};

const shotTextZh: Record<string, string> = {
  "extreme-wide": "超远景",
  wide: "远景",
  full: "全景（完整人物入画）",
  medium: "中景（腰部以上）",
  "medium-close": "中近景（胸部以上）",
  close: "特写（面部占满大部分画面）",
  "extreme-close": "极特写（眼睛/手/物件的细节）",
  insert: "细节插入镜头",
};

const angleTextZh: Record<string, string> = {
  "eye-level": "平视镜头",
  low: "低角度仰拍",
  high: "高角度俯拍",
  "birds-eye": "正上方的鸟瞰",
  "worms-eye": "贴地的虫视",
  "over-shoulder": "过肩构图",
  dutch: "荷兰倾斜",
  pov: "第一人称视角",
};

const heightTextZh: Record<string, string> = {
  ground: "摄影机在地面高度",
  knee: "摄影机在膝盖高度",
  waist: "摄影机在腰部高度",
  eye: "摄影机在眼睛高度",
  above: "摄影机略高于头顶",
  overhead: "摄影机高高在上",
};
const lensTextZh: Record<string, string> = {
  "ultra-wide": "超广角镜头感：夸张的透视和纵深",
  wide: "广角镜头感：环境在主体周围铺开",
  normal: "标准镜头：自然透视",
  telephoto: "长焦镜头感：景深压缩，背景紧贴主体",
  macro: "微距：一个小细节占满画面",
};
const dofTextZh: Record<string, string> = {
  deep: "深景深：从前景到背景都清晰",
  shallow: "浅景深：对焦主体清晰，其余柔和虚化",
};
const purposeTextZh: Record<string, string> = {
  establish: "交代地点和在场的人",
  reveal: "揭示读者尚未看到的东西",
  reaction: "表现反应",
  insert: "重要细节的近景插入",
  action: "在最清晰的瞬间表现动作",
  dialogue: "承载对话",
  transition: "衔接到下一个时刻或地点",
};
const viewTextZh: Record<string, string> = {
  frontal: "从正面看",
  "three-quarter": "四分之三视角",
  profile: "侧面",
  back: "从背后看",
  "over-the-shoulder": "越过肩膀看",
  pov: "观众透过其眼睛看",
};
const facingTextZh: Record<string, string> = {
  camera: "面向镜头",
  "screen-left": "面向画面左侧",
  "screen-right": "面向画面右侧",
  away: "背对镜头",
};
const figureLineZh = (f?: { view?: string; facing?: string; eyeLine?: string; depth?: string; holding?: string }) =>
  f
    ? [
        f.view ? (viewTextZh[f.view] ?? f.view) : "",
        f.facing ? (facingTextZh[f.facing] ?? f.facing) : "",
        f.eyeLine ? `看向${clean(f.eyeLine)}` : "",
        f.depth ? `位于${f.depth}层` : "",
        f.holding ? `手持${clean(f.holding)}` : "",
      ]
    : [];

function orientationZh(ar: number) {
  if (ar > 1.3) return "横构图";
  if (ar < 0.77) return "竖构图";
  return "方构图";
}

export const panelGenerationZhV16: ImageTemplate<PanelPromptInput> = {
  name: "panel-generation",
  version: 16,
  kind: "image",
  locale: "zh",
  description: "根据结构化分镜状态编译的单幅漫画分镜画面。",
  body: "角色/目标、构图参考、项目美术方向、场景上下文、分镜意图、参考图、角色、规范外观要求、故事圣经（必须成立）、服装、动作、表情、镜头、构图、地点、道具、灯光、连续性、对白负空间、严格排除",
  compile(i) {
    const s = i.panel.spec;
    const d = i.draft ?? {};
    const chars = i.characters;
    const refNotes: string[] = [];
    for (const c of chars) {
      if (c.referenceImageIndex)
        refNotes.push(`${c.name} 是参考图 ${c.referenceImageIndex} 中的人物。请精确保持其脸、发型、眼型、肤色和比例。`);
      if (c.outfitReference)
        refNotes.push(
          `${c.name} 穿着参考图 ${c.outfitReference.imageIndex} 中的“${clean(c.outfitReference.name)}”服装。只复制衣物，不要复制脸。`,
        );
    }
    const li = i.location?.referenceImageIndex;
    if (li)
      refNotes.push(
        i.location?.referenceKind === "location_sheet"
          ? `参考图 ${li} 是展示该地点多个方向的设定表：用它确定空间里每样东西的位置和样子，只画本分镜摄影机看到的那一个视图，作为一幅连续画面，绝不要照搬设定表的分格布局。`
          : i.location?.referenceKind === "location_panorama"
            ? `参考图 ${li} 是横跨整个地点的全景图：用它确定空间里每样东西的位置，只框取本分镜摄影机看到的部分，不要全景曲度。`
            : i.location?.state?.hasReference
              ? `地点现在的样子（${clean(i.location.state.name)}）与参考图 ${li} 一致。`
              : `地点与参考图 ${li} 一致。`,
      );
    for (const p of i.props)
      if (p.referenceImageIndex)
        refNotes.push(
          p.referenceKind === "prop_multi_angle"
            ? `${p.name} 在参考图 ${p.referenceImageIndex} 中从多个角度展示：只画一次，使用本分镜需要的角度。`
            : `${p.name} 与参考图 ${p.referenceImageIndex} 一致。`,
        );
    if (i.guide)
      refNotes.push(
        `参考图 ${i.guide.imageIndex} 是粗略的构图/姿势草图：${
          i.guide.strength === "strict"
            ? "严格遵循其构图、取景、镜头角度以及每个人物的位置和姿势"
            : "把它作为构图、取景和姿势的宽松参考；两者不一致时以本描述为准"
        }。忽略它的绘画风格、线条质量以及其中的任何文字或标记。身份、服装和一切外观都来自其他参考图和描述，绝不来自草图。`,
      );
    if (i.previousPanelImageIndex)
      refNotes.push(
        `参考图 ${i.previousPanelImageIndex} 是上一分镜，仅用于场景和灯光的连续性。不要从它复制角色身份；上方的角色参考才是唯一依据。`,
      );

    const nobody = chars.length === 0;
    const dir = i.direction;
    const continuity = [
      ...new Set(
        [...(i.continuity ?? []), ...(s?.continuityRequirements ?? []), ...(d.continuity ?? [])]
          .map(clean)
          .filter(Boolean),
      ),
    ];
    const negative = s?.negativeSpace;

    return join([
      i.film && i.panel.aspectRatio < 1
        ? `创作一个电影感的竖屏 ${i.panel.aspectRatio > 0.54 && i.panel.aspectRatio < 0.59 ? "9:16" : `${i.panel.aspectRatio.toFixed(2)}:1`} 影片画幅，风格为${i.style.definition?.photoreal ? "写实电影" : `${kindLabel(i.style)}插画`}，用于手机竖持观看的旁白视频。满版竖构图：主体与场景自上而下堆叠，焦点主体在画面中间三分之一并完整入画，上下留出缓慢镜头运动的空间。只要画面。`
        : i.film
          ? `创作一个电影感的 ${i.panel.aspectRatio > 1.7 && i.panel.aspectRatio < 1.85 ? "16:9" : `${i.panel.aspectRatio.toFixed(2)}:1`} 影片画幅，风格为${i.style.definition?.photoreal ? "写实电影" : `${kindLabel(i.style)}插画`}，用于旁白视频。满版构图，在宽银幕上清晰可读，有明确的焦点主体并在其周围留出缓慢镜头运动的空间。只要画面。`
          : `创作一幅干净的${i.style.definition?.photoreal ? "写实电影剧照" : `${kindLabel(i.style)}分镜`}，${orientationZh(i.panel.aspectRatio)}（宽高比约 ${i.panel.aspectRatio.toFixed(2)}:1）。只要画面。`,
      i.guide
        ? section("姿势/构图", [
            i.guide.strength === "strict"
              ? `从参考图 ${i.guide.imageIndex} 的草图复制每个人物的姿势、每个人物在画面中的位置以及取景。当下方写明的构图、动作或故事节拍与草图在姿势、人物位置或取景上不一致时，以草图为准。身份、服装和一切外观仍来自角色参考图和描述，绝不来自草图。`
              : `以参考图 ${i.guide.imageIndex} 的草图为起点，确定姿势、人物站位和取景；下方描述可以对其调整。`,
            i.guide.pose?.trim() ? `姿势（文字）：${clean(i.guide.pose)}` : "",
          ])
        : "",
      styleSectionZh(i.style),
      i.scene
        ? section("场景上下文", [
            clean(i.scene.title),
            clean(i.scene.summary),
            line("时间", i.scene.time),
            line("天气", i.scene.weather),
          ])
        : "",
      section("分镜意图", [
        clean(d.intent) || clean(s?.beat) || clean(i.panel.storyBeat),
        s?.emotion ? `情绪：${clean(s.emotion)}` : "",
      ]),
      refNotes.length ? section("参考图", refNotes) : "",
      section(
        "角色",
        nobody
          ? ["本分镜不出现任何角色。"]
          : chars
              .map((c) => {
                const staged = [clean(c.panel?.position), ...figureLineZh(dir?.figures.find((f) => f.name === c.name))];
                return `${c.name}${staged.filter(Boolean).length ? ` —— ${staged.filter(Boolean).join("，")}` : ""}`;
              })
              .concat([`画面中恰好 ${chars.length} 个角色。不要添加其他人。`]),
      ),
      nobody
        ? ""
        : section(
            "规范外观要求",
            chars.map(
              (c) =>
                `${c.name}（设计 v${c.versionNumber}）：\n${characterAppearanceZh(c.name, c.bible, c.immutableTraits)}`,
            ),
          ),
      i.canon?.length ? section("故事圣经（必须成立）", i.canon.map(clean).filter(Boolean)) : "",
      nobody
        ? ""
        : section(
            "服装",
            chars.map(
              (c) => `${c.name}：${clean(c.panel?.outfit) || clean(c.outfit) || clean(c.bible.wardrobe) || "既定服装"}`,
            ),
          ),
      section("动作", [
        clean(d.action) || clean(s?.action),
        ...chars.map((c) =>
          c.panel?.action || c.panel?.pose
            ? `${c.name}：${[c.panel.pose, c.panel.action].map(clean).filter(Boolean).join("，")}`
            : "",
        ),
      ]),
      section("表情", [
        clean(d.expression),
        ...chars.map((c) => (c.panel?.expression ? `${c.name}：${clean(c.panel.expression)}` : "")),
      ]),
      section("镜头", [
        shotTextZh[i.panel.shotType] ?? i.panel.shotType,
        i.panel.cameraAngle ? (angleTextZh[i.panel.cameraAngle] ?? i.panel.cameraAngle) : "",
        dir?.cameraHeight ? (heightTextZh[dir.cameraHeight] ?? "") : "",
        dir?.lens ? (lensTextZh[dir.lens] ?? "") : "",
        dir?.depthOfField ? (dofTextZh[dir.depthOfField] ?? "") : "",
        dir?.purpose ? `镜头目的：${purposeTextZh[dir.purpose] ?? dir.purpose}。` : "",
      ]),
      section("构图", [
        dir?.focus ? `焦点主体：${clean(dir.focus)}。视线最先落在这里。` : "",
        clean(d.composition) || clean(s?.composition),
        line("前景", s?.foreground),
        line("中景", s?.midground),
        line("背景", s?.background),
      ]),
      i.location
        ? section("地点", [
            `${i.location.name}：${clean(i.location.description.summary)}`,
            i.location.description.keyFeatures.length
              ? line("可辨认特征", i.location.description.keyFeatures.join("；"))
              : "",
            i.location.state
              ? line(
                  `现在的样子（${clean(i.location.state.name)}）`,
                  i.location.state.description || i.location.state.name,
                )
              : "",
          ])
        : "",
      i.props.length
        ? section(
            "道具",
            i.props.map(
              (p) =>
                `${p.name}：${clean(p.description.summary)}${p.description.immutableTraits.length ? `（${p.description.immutableTraits.join("；")}）` : ""}`,
            ),
          )
        : "",
      section("灯光", [clean(d.lighting) || clean(s?.lighting) || clean(i.location?.description.lighting)]),
      continuity.length ? section("连续性", continuity) : "",
      i.reserveTextSpace === false || i.film
        ? ""
        : section("对白负空间", [
            negative
              ? `在${clean(negative.area)}留出干净、不杂乱的空间，供稍后添加${negative.purpose}。`
              : "在画面顶部附近留出一些平静的负空间。",
            "为对白留出视觉空间，但不要画出对白或对话气泡。",
          ]),
      section("严格排除", [
        ...STRICT_BASE_ZH,
        ...(nobody
          ? ["不要添加任何人物。"]
          : [
              "不要改变角色身份。",
              "不要改变发型或发色。",
              "不要改变眼睛颜色。",
              "不要随意更换服装。",
              "不要添加额外人物。",
            ]),
        FULL_BLEED_ZH,
        "只表现一个冻结的瞬间；只出现列出的角色，每个都与参考图和外观要求一致。",
        FINISH_ZH,
      ]),
    ]);
  },
};

export const panelEditZhV5: ImageTemplate<PanelEditInput> = {
  name: "panel-edit",
  version: 5,
  kind: "image",
  locale: "zh",
  description: "对现有分镜进行有针对性的蒙版编辑。",
  body: "角色/目标、编辑、身份、风格、严格排除",
  compile(i) {
    return join([
      "编辑图 1（当前分镜）。只改变透明的蒙版区域；蒙版之外的一切在内容、风格、灯光和构图上保持像素级一致。",
      section("编辑", [i.operation ? `操作：${i.operation}` : "", clean(i.instruction)]),
      i.characters.length
        ? section(
            "身份",
            i.characters.map(
              (c) =>
                `${c.name}${c.referenceImageIndex ? ` 与参考图 ${c.referenceImageIndex} 一致` : ""}。${c.immutableTraits.length ? `永不改变：${c.immutableTraits.join("；")}。` : ""}`,
            ),
          )
        : "",
      section("风格", [
        `保持现有的${i.style.presetName ?? "美术"}风格。${colorDirective(i.style)}`,
        "在蒙版边缘无缝融合：匹配周围画面的线条粗细、明暗、颜色、光照方向和透视。",
        FINISH_ZH,
      ]),
      section("严格排除", [...STRICT_BASE_ZH, "不要改动未蒙版的区域。"]),
    ]);
  },
};

export const coverZhV5: ImageTemplate<CoverInput> = {
  name: "cover",
  version: 5,
  kind: "image",
  locale: "zh",
  description: "不含标题文字的封面画面（标题由应用合成）。",
  body: "角色/目标、项目美术方向、故事、角色、构图、呈现、严格排除",
  compile(i) {
    return join([
      `为一部${kindLabel(i.style)}系列创作竖版封面画面。只要画面——标题稍后由我们的排版软件添加。`,
      styleSectionZh(i.style),
      section("故事", [clean(i.summary)]),
      i.characters.length
        ? section(
            "角色",
            i.characters.map(
              (c) =>
                `${c.name}${c.referenceImageIndex ? `（参考图 ${c.referenceImageIndex} 中的人物）` : ""}：${clean(c.appearance)}`,
            ),
          )
        : "",
      section("构图", [
        clean(i.composition) || "有戏剧性的主角构图，主角突出。",
        "顶部 25% 保持相对平静以放置标题，底部 12% 留给副标题。",
      ]),
      section("呈现", [FULL_BLEED_ZH, FINISH_ZH]),
      section("严格排除", [...STRICT_BASE_ZH, "不要标题文字。", "不要改变角色身份。"]),
    ]);
  },
};

export const thumbnailZhV2: ImageTemplate<ThumbnailInput> = {
  name: "thumbnail",
  version: 2,
  kind: "image",
  locale: "zh",
  description: "不含文字的 16:9 视频缩略图背景（标题由应用合成）。",
  body: "角色/目标、项目美术方向、故事、角色、构图、呈现、严格排除",
  compile(i) {
    const clear = i.side === "left" ? "左" : "右";
    const subject = i.side === "left" ? "右" : "左";
    return join([
      `为一部旁白${kindLabel(i.style)}视频创作一张 16:9 缩略图。只要画面——醒目的标题稍后由我们的排版软件添加。`,
      styleSectionZh(i.style),
      section("故事", [clean(i.summary)]),
      i.characters.length
        ? section(
            "角色",
            i.characters.map(
              (c) =>
                `${c.name}${c.referenceImageIndex ? `（参考图 ${c.referenceImageIndex} 中的人物）` : ""}：${clean(c.appearance)}`,
            ),
          )
        : "",
      section("构图", [
        clean(i.composition) || "故事中一个醒目的瞬间：主角的特写，情绪强烈且可读。",
        `把焦点主体放在画面${subject}半部，尽量大，即使在小尺寸下脸也清晰可见。`,
        `画面${clear}侧 40% 保持较暗且不杂乱，用于放置标题。`,
        "高对比度、饱和的主色和清晰的剪影：它必须在列表中作为小图也能读清。",
      ]),
      section("呈现", [FULL_BLEED_ZH, FINISH_ZH]),
      section("严格排除", [...STRICT_BASE_ZH, "不要标题或头条文字。", "不要改变角色身份。"]),
    ]);
  },
};

const COVERAGE_CELLS_ZH = [
  "远景：整个场景以及其中的所有人",
  "全景：完整人物，从头到脚",
  "中景：腰部以上",
  "特写：主角的脸占满分格",
  "极特写：眼睛、手或一个人物身上一个说明性的细节",
  "过肩：越过一个人物的肩膀看向另一个人，或看向他们所看的东西",
  "插入：该时刻的关键物件或细节",
  "低角度：摄影机低处仰拍",
  "高角度：摄影机高处俯拍",
];

export const coverageSheetZhV2: ImageTemplate<PanelPromptInput> = {
  name: "coverage-sheet",
  version: 2,
  kind: "image",
  locale: "zh",
  description: "一张图：同一故事瞬间九个机位的 3x3 网格，用于挑选分镜取景。",
  body: "角色/目标（3x3 网格，九个机位按顺序）、分镜提示词去掉镜头/文字空间后的各段、网格规则",
  compile(i) {
    const panel = panelGenerationZhV16.compile({
      ...i,
      guide: undefined,
      direction: null,
      reserveTextSpace: false,
    });
    const blocks = panel
      .split("\n\n")
      .slice(1)
      .filter((b) => !/^(镜头|姿势\/构图|对白负空间)：/.test(b));
    return join([
      `创作一张覆盖图，风格为${i.style.definition?.photoreal ? "写实电影" : kindLabel(i.style)}：一张图分成 3x3 网格的九个等大分格，格间有细而干净的白色间隔，每格与整图形状相同（宽高比约 ${i.panel.aspectRatio.toFixed(2)}:1）。每格展示下方描述的同一个瞬间——同样的人、衣服、地点、光线和动作——只是机位不同。只要画面。`,
      section(
        "分格（从左到右，从上到下）",
        COVERAGE_CELLS_ZH.map((t, n) => `${n + 1}. ${t}`),
      ),
      ...blocks,
      section("网格规则", [
        "九个分格中的身份、服装、地点和灯光完全一致；只有摄影机改变。",
        "不要编号、字幕、标签、分格内的边框或任何文字。",
      ]),
    ]);
  },
};

/** 镜头运动，来自分镜的 motion 设置。 */
const CLIP_CAMERA_ZH: Record<string, string> = {
  auto: "适合该时刻的缓慢稳定镜头运动",
  static: "固定机位；只有主体在动",
  "pan-left": "缓慢向左摇镜",
  "pan-right": "缓慢向右摇镜",
  "pan-up": "缓慢向上摇镜",
  "pan-down": "缓慢向下摇镜",
  "push-in": "缓慢推近主体",
  "pull-out": "缓慢从主体拉远",
};

const clipCameraZh = (motion: string, ownAction: boolean) =>
  motion === "auto" && ownAction
    ? "如上方动作所述；否则使用固定机位"
    : (CLIP_CAMERA_ZH[motion] ?? CLIP_CAMERA_ZH.auto!);

const PART_DEFAULT_ZH = {
  first: "开始动作并让其展开；不要完成它，它会在下一段继续。",
  middle: "从当前状态精确接着推进动作，即自然的下一步；暂时不要完成。",
  last: "让动作自然结束，并停在可以保持的平静收尾瞬间。",
};

export const panelClipZhV3: ImageTemplate<PanelClipInput> = {
  name: "panel-clip",
  version: 3,
  kind: "image",
  locale: "zh",
  description: "单个镜头的视频模型提示词：从图像生成运动，或仅用文字描述该镜头。",
  body: "角色/目标、来源、场景、角色、时长与镜头、动作、结尾",
  compile(i) {
    const part = i.part;
    const partLine = part
      ? part.direction
        ? `本段（第 ${part.index} 段，共 ${part.count} 段）${part.fromSec}–${part.toSec} 秒：${clean(part.direction)}`
        : `本段（第 ${part.index} 段，共 ${part.count} 段）${part.fromSec}–${part.toSec} 秒：${
            part.index === 1
              ? PART_DEFAULT_ZH.first
              : part.index === part.count
                ? PART_DEFAULT_ZH.last
                : PART_DEFAULT_ZH.middle
          }`
      : "";
    return join([
      i.fromImage
        ? `让图 1 动起来，做成一个约 ${i.seconds} 秒、${shotTextZh[i.shotType] ?? i.shotType}${i.cameraAngle ? `、${angleTextZh[i.cameraAngle] ?? i.cameraAngle}` : ""}的镜头。只增加运动；人物身份、服装、地点、光线和风格与图 1 完全一致。`
        : `创作一个约 ${i.seconds} 秒的${kindLabel(i.style)}动画镜头，${shotTextZh[i.shotType] ?? i.shotType}${i.cameraAngle ? `、${angleTextZh[i.cameraAngle] ?? i.cameraAngle}` : ""}。`,
      styleSectionZh(i.style),
      i.location ? section("场景", [clean(i.location)]) : "",
      i.cast.length
        ? section(
            "角色",
            i.cast.map((c) => `${c.name}：${clean(c.look)}`),
          )
        : "",
      section("动作", [clean(i.action) || clean(i.beat), partLine]),
      section("镜头", [clipCameraZh(i.motion, Boolean(clean(i.action)))]),
      part?.before.length ? section("此前各段", part.before.map(clean)) : "",
      section("结尾", [
        i.endFrame
          ? "最后一帧必须落在一个明确的、稳定的画面上，使下一个镜头可以从它继续。"
          : "以平静、可停留的画面结束。",
        FINISH_ZH,
        "不要文字、字幕、对白、字母、水印或标志。",
      ]),
    ]);
  },
};

export const IMAGE_TEMPLATES_ZH: ImageTemplate<never>[] = [
  characterReferenceZhV6,
  locationReferenceZhV7,
  propReferenceZhV6,
  styleReferenceZhV6,
  panelGenerationZhV16,
  coverageSheetZhV2,
  panelClipZhV3,
  panelEditZhV5,
  coverZhV5,
  thumbnailZhV2,
] as unknown as ImageTemplate<never>[];
