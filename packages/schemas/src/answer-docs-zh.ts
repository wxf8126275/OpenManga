/**
 * The Chinese form of ANSWER_FIELD_DOCS: the same schema names and field paths (which stay English, because
 * they are the answer's own keys), with each description in Simplified Chinese. Used by the manual-answer guide
 * and docs/zh-CN/ANSWER_FORMATS.md; a path with no entry falls back to the English description.
 */
import type { FieldDocs } from "./answer-format.ts";

type Key = string;

const ZH: Record<Key, string> = {
  // StoryAnalysis
  "StoryAnalysis\u0000": "从源文本提取的故事圣经：角色、地点、道具、世界观与章节划分。",
  "StoryAnalysis\u0000title": "故事的标题。",
  "StoryAnalysis\u0000summary": "整个故事的简短摘要。会随分析一起展示以供审阅。",
  "StoryAnalysis\u0000genre": "主要类型。会随分析一起展示以供审阅。",
  "StoryAnalysis\u0000subgenre": "其下更细分的类型。会随分析一起展示以供审阅。",
  "StoryAnalysis\u0000tone": "故事的整体基调。会随分析一起展示以供审阅。",
  "StoryAnalysis\u0000themes": "情节之下故事真正讲述的内容，每项一条。",
  "StoryAnalysis\u0000setting": "故事发生的地点。若项目尚无世界观笔记，会写入其中，供规划阶段使用。",
  "StoryAnalysis\u0000period": "故事发生的时间；追加在设定之后写入世界观笔记。",
  "StoryAnalysis\u0000pacing": "故事的推进速度。会随分析一起展示以供审阅。",
  "StoryAnalysis\u0000visualMotifs": "在故事中反复出现的意象，每项一条。会加入项目的世界观笔记。",
  "StoryAnalysis\u0000protagonistKey": "主角的 key。必须等于某个 `characters[].key`。",
  "StoryAnalysis\u0000characters":
    "故事中出现或有所行动的每个人，各列一次。除非已存在相同 key 或姓名的角色，否则每人都成为项目角色表中的一个角色。",
  "StoryAnalysis\u0000characters[].key": "该角色的简短小写标识符。其他字段通过此 key 引用该角色。",
  "StoryAnalysis\u0000characters[].name": "角色在角色表中显示的名字。",
  "StoryAnalysis\u0000characters[].aliases": "文本中用于指同一人的其他名字、称号或描述，以免被重复计数。",
  "StoryAnalysis\u0000characters[].role": "角色在故事中的身份或作用。",
  "StoryAnalysis\u0000characters[].bible":
    "角色的外貌与行为方式，精确到足以在每个分镜中一致地绘制。它会成为该角色的第一版设计。",
  "StoryAnalysis\u0000characters[].bible.genderPresentation": "角色的性别呈现方式，即绘制时应呈现的样子。",
  "StoryAnalysis\u0000characters[].bible.ageRange": "表面年龄，最好以数字区间表示。",
  "StoryAnalysis\u0000characters[].bible.height": "身高，最好相对于其他角色给出。",
  "StoryAnalysis\u0000characters[].bible.build": "体型与骨架。",
  "StoryAnalysis\u0000characters[].bible.faceShape": "脸型。",
  "StoryAnalysis\u0000characters[].bible.skinTone": '肤色。图像提示词会在其后附加 "skin" 一词。',
  "StoryAnalysis\u0000characters[].bible.eyes": "眼睛形状与颜色。",
  "StoryAnalysis\u0000characters[].bible.eyebrows": "眉毛形状与颜色。",
  "StoryAnalysis\u0000characters[].bible.nose": "鼻子形状。",
  "StoryAnalysis\u0000characters[].bible.mouth": "嘴与嘴唇。",
  "StoryAnalysis\u0000characters[].bible.hair": "发色的准确颜色、长度与样式。",
  "StoryAnalysis\u0000characters[].bible.facialHair": "胡须；没有则留空。",
  "StoryAnalysis\u0000characters[].bible.distinctiveFeatures": "有助于区分角色的可见标记，每项一条。",
  "StoryAnalysis\u0000characters[].bible.wardrobe":
    '带颜色与材质的默认服装。它成为角色的 "Default" 装扮，当分镜未指定其他装扮时绘制此套。',
  "StoryAnalysis\u0000characters[].bible.accessories": "角色除衣物外佩戴的物品，每项一条。",
  "StoryAnalysis\u0000characters[].bible.weapons": "角色携带的武器，每项一条；没有则为空。",
  "StoryAnalysis\u0000characters[].bible.props": "角色通常随身携带的物品，每项一条。",
  "StoryAnalysis\u0000characters[].bible.personality": "用寥寥数语描述性格。与外貌分开保存，以免作为外观进入绘图中。",
  "StoryAnalysis\u0000characters[].bible.visualMannerisms":
    "性格如何体现在姿态与手势上；图像提示词用它生成角色的参考设定图。",
  "StoryAnalysis\u0000characters[].bible.defaultExpression": "分镜未另行说明时角色呈现的表情。",
  "StoryAnalysis\u0000characters[].bible.immutableTraits":
    '3-6 个简短、可见的身份标识，在每个分镜中都必须保持不变。图像提示词会将其列为 "never change"。切勿在此填写性格或剧情事实。',
  "StoryAnalysis\u0000characters[].bible.outfitVariants":
    "角色在故事中穿着的其他装扮。每套带描述的装扮都会成为该角色的额外装扮，与默认服装并列。",
  "StoryAnalysis\u0000characters[].bible.outfitVariants[].name": "该装扮的简短名称。",
  "StoryAnalysis\u0000characters[].bible.outfitVariants[].description":
    "装扮的外观，包含颜色与材质。没有描述的装扮不会被创建。",
  "StoryAnalysis\u0000characters[].bible.summary": "对整体造型的一两句话描述。",
  "StoryAnalysis\u0000relationships": "角色之间的关系，每对、每个方向各一条。",
  "StoryAnalysis\u0000relationships[].from": "观察该关系的角色 key。必须匹配某个角色 key。",
  "StoryAnalysis\u0000relationships[].to": "另一角色的 key。必须匹配某个角色 key。",
  "StoryAnalysis\u0000relationships[].kind": "关系是什么，一两个词。",
  "StoryAnalysis\u0000relationships[].notes": "关于该关系的其他补充。",
  "StoryAnalysis\u0000locations":
    "故事中使用的地点。除非已存在相同 key 或名称的地点，否则每个都会成为项目中的一个地点。",
  "StoryAnalysis\u0000locations[].key": "该地点的简短小写标识符。其他字段通过此 key 引用它。",
  "StoryAnalysis\u0000locations[].name": "地点在项目中显示的名称。",
  "StoryAnalysis\u0000locations[].description": "地点的外观。它会成为该地点的第一版描述。",
  "StoryAnalysis\u0000locations[].description.kind": "地点属于哪种类型：房间、建筑、街道、车厢内部、风景等。",
  "StoryAnalysis\u0000locations[].description.architecture": "建筑风格、结构与材料。",
  "StoryAnalysis\u0000locations[].description.layout": "空间布局，以便从任意角度都能一致绘制。",
  "StoryAnalysis\u0000locations[].description.palette": "构成该地点的色彩。",
  "StoryAnalysis\u0000locations[].description.lighting":
    "地点的典型光线。当分镜的提示词草稿和规格都未指明光线时，会回退使用它。",
  "StoryAnalysis\u0000locations[].description.atmosphere": "地点给人的感觉。",
  "StoryAnalysis\u0000locations[].description.keyFeatures": "3-6 个使地点易于辨认的特征；分镜图像会被要求呈现它们。",
  "StoryAnalysis\u0000locations[].description.immutableTraits": "地点在图像之间绝不能改变的特征，每项一条。",
  "StoryAnalysis\u0000locations[].description.summary": "对地点的一两句话描述。分镜图像提示词用它来描述该地点。",
  "StoryAnalysis\u0000props": "故事中的重要物品。",
  "StoryAnalysis\u0000props[].key": "该物品的简短小写标识符。其他字段通过此 key 引用它。",
  "StoryAnalysis\u0000props[].name": "物品在项目中显示的名称。",
  "StoryAnalysis\u0000props[].recurring": "该物品是否在多个场景中具有视觉重要性。只有反复出现的道具才会加入项目。",
  "StoryAnalysis\u0000props[].description": "物品的外观。它会成为该道具的第一版描述。",
  "StoryAnalysis\u0000props[].description.kind": "它属于哪种物品。",
  "StoryAnalysis\u0000props[].description.material": "它的材质。",
  "StoryAnalysis\u0000props[].description.size": "它的大小。",
  "StoryAnalysis\u0000props[].description.colors": "它的颜色。",
  "StoryAnalysis\u0000props[].description.keyFeatures": "使物品易于辨认的细节，每项一条。",
  "StoryAnalysis\u0000props[].description.immutableTraits":
    "物品在图像之间绝不能改变的特征。分镜提示词会在道具旁列出它们。",
  "StoryAnalysis\u0000props[].description.summary": "对物品的一两句话描述。分镜图像提示词用它来描述该道具。",
  "StoryAnalysis\u0000world": "故事世界观中普遍成立的事实。",
  "StoryAnalysis\u0000world.worldRules": "世界观的规则，每项一条。会加入项目的世界观笔记。",
  "StoryAnalysis\u0000world.factions": "故事中的团体、组织或阵营。会加入项目的世界观笔记。",
  "StoryAnalysis\u0000world.factions[].name": "团体的名称。",
  "StoryAnalysis\u0000world.factions[].description": "他们是谁以及他们想要什么。",
  "StoryAnalysis\u0000world.uniforms": "故事中出现的制服，每项一条。",
  "StoryAnalysis\u0000world.technology": "科技的水平与类型。会加入项目的世界观笔记。",
  "StoryAnalysis\u0000world.magicSystem": "魔法如何运作（如果有）；会加入世界观笔记。没有魔法时，留空或说明没有。",
  "StoryAnalysis\u0000world.recurringScenery": "经常反复出现的背景，每项一条。",
  "StoryAnalysis\u0000world.vehicles": "故事中的载具，每项一条。",
  "StoryAnalysis\u0000world.notes": "关于世界观的其他内容。",
  "StoryAnalysis\u0000plotBeats": "故事的重大事件，按顺序排列。会随分析一起展示以供审阅。",
  "StoryAnalysis\u0000plotBeats[].order": "该事件在故事中的位置，从 1 开始计数。",
  "StoryAnalysis\u0000plotBeats[].summary": "此事件中发生了什么。",
  "StoryAnalysis\u0000plotBeats[].characters": "此事件中角色的 key。每个都必须匹配某个角色 key。",
  "StoryAnalysis\u0000plotBeats[].locationKey": "此事件发生地点的 key。必须匹配某个地点 key。",
  "StoryAnalysis\u0000chapters":
    "按自然分段将故事划分成的章节；至少一章。每章都会成为项目中的一个章节，并附上其对应的源文本部分。",
  "StoryAnalysis\u0000chapters[].order": "章节的位置，从 1 开始计数。",
  "StoryAnalysis\u0000chapters[].title": "章节的标题。若早先分析已存在同名章节，则该章节会被跳过。",
  "StoryAnalysis\u0000chapters[].summary": "本章发生了什么，以及到章末时改变了什么。",
  "StoryAnalysis\u0000chapters[].sourceStart":
    "章节开头的约 12 个词，须从源文本原样复制。应用会搜索这些词来切分源文本；若找不到，则改为平均切分。",
  "StoryAnalysis\u0000chapters[].beats": "章节的主要事件，按顺序排列，每项一条。",
  // NarrationLintReport
  "NarrationLintReport\u0000": "听众会在某一章旁白中注意到的问题。findings 列表为空是好的回答。",
  "NarrationLintReport\u0000findings": "发现的每个问题，最严重的在前。只报告真正的问题，不要报告风格偏好或有意的重复。",
  "NarrationLintReport\u0000findings[].type":
    "repeated_meaning：本章中换个说法表达同一意思的台词；cross_chapter_repeat：重述了早前章节旁白已讲过内容的台词；fact_overexplained：听众已听过两次之后又被再次解释的事实；describes_frame：仅仅描述画面本身已呈现内容的台词。",
  "NarrationLintReport\u0000findings[].lines": "涉及台词的 key（按提示词所列的 L1、L2……），即应当最先修改的台词。",
  "NarrationLintReport\u0000findings[].relatedChapters":
    "对于 cross_chapter_repeat 和 fact_overexplained：已经讲过该内容的早前章节编号。",
  "NarrationLintReport\u0000findings[].severity": "听众会注意到的程度：low、medium 或 high。",
  "NarrationLintReport\u0000findings[].explanation": "一两句可供编剧据以修改的说明：什么在重复，或画面已展示了什么。",
  // NarrationFix
  "NarrationFix\u0000": "仅对被标记旁白台词的改写。未包含的每行保持原样。",
  "NarrationFix\u0000lines": "为每一条你改写的被标记台词提供一个条目。未被任何问题指出的台词会被拒绝。",
  "NarrationFix\u0000lines[].line": "被标记台词的 key（L1、L2……），按提示词所列。",
  "NarrationFix\u0000lines[].text": "新的台词：意思、事实、名称、时态相同，长度大致相当，且不再有该问题。",
  // StoryCoverageMap
  "StoryCoverageMap\u0000": "改编方案如何逐一对应地覆盖源故事的某一部分，按段落说明。",
  "StoryCoverageMap\u0000paragraphs": "为该部分的每一个段落按其 key 各提供一个条目；缺少任何一条的回答都会被退回。",
  "StoryCoverageMap\u0000paragraphs[].paragraph": "段落的 key，按提示词的编号（P1、P2……）。",
  "StoryCoverageMap\u0000paragraphs[].weight": "该段落对故事的重要程度：1（可以删减的细节）到 5（不可或缺的转折点）。",
  "StoryCoverageMap\u0000paragraphs[].coveredBy":
    "讲述了该段落内容的场景 key（C2.S1）；当某章节讲述了它但未列出其场景时，则为章 key（C2）。若方案中没有任何内容讲述它则为空；仅当方案确实讲述了两遍时才填多个。",
  // YoutubePackage
  "YoutubePackage\u0000": "用于在 YouTube 发布旁白视频的文案。保存在项目中，之后可编辑。",
  "YoutubePackage\u0000titles": "标题选项，最强的在前，每个不超过 100 个字符。",
  "YoutubePackage\u0000description":
    "视频描述：一个引子、不剧透结局的故事简介，以及一句邀请观众继续观看的话。章节时间戳由应用添加，请勿包含。",
  "YoutubePackage\u0000tags": "搜索标签，最具体的在前。",
  "YoutubePackage\u0000pinnedComment": "一条要置顶在视频下方的评论，通常是能引发回复的提问。没有则留空。",
  "YoutubePackage\u0000thumbnailHeadlines": "可供选择的简短缩略图标题（两到五个词）。",
  // AgentPlan
  "AgentPlan\u0000": "你为所给目标制定的计划，会展示给用户，在任何执行开始前获得批准。",
  "AgentPlan\u0000summary": "你将要做什么、以及不会碰什么，用两三句话说明。",
  "AgentPlan\u0000steps": "按顺序排列的步骤，最多 20 个。",
  "AgentPlan\u0000steps[].title": "一个步骤，以用户应读到的方式表述。",
  "AgentPlan\u0000steps[].tools": "该步骤会调用的工具，使用目录中的名称。",
  "AgentPlan\u0000estimatedCostUsd": "该计划在提供商额度上的花费；不花费任何额度时为 null。",
  "AgentPlan\u0000risks": "可能出错或需要用户注意的事项；没有则为空。",
  // AgentStep
  "AgentStep\u0000": "你朝目标迈出的下一步：一次工具调用，或 done。",
  "AgentStep\u0000thought": "为什么这是下一步，用一两句话说明。用户会看到它。",
  "AgentStep\u0000action": "现在要调用的那一个工具；已完成时为 null。",
  "AgentStep\u0000action.tool": "目录中的工具名称，或 describe_tools。",
  "AgentStep\u0000action.arguments": "该工具的参数，需符合其输入 schema。",
  "AgentStep\u0000done": "当目标已达成或无法继续时为 true；此时 action 留为 null。",
  "AgentStep\u0000summary": "完成时：做了什么，以及还剩什么留给用户。否则为空。",
  // SocialCopy
  "SocialCopy\u0000":
    "为你收到的每条再创作计划内容生成一条社交媒体标题和文案，按 id 对应，并为每个视频生成一句口播钩子。",
  "SocialCopy\u0000items": "每个给定条目一项。",
  "SocialCopy\u0000items[].id": "条目的 id，与给定值完全一致。",
  "SocialCopy\u0000items[].title": "帖子的简短、引人好奇的标题（100 个字符以内）。",
  "SocialCopy\u0000items[].caption": "帖子文案：一句钩子，一两句描述这一刻但不剧透结局，再加几个话题标签。",
  "SocialCopy\u0000items[].hook":
    "仅用于短片、预告片和先导片：旁白在第一个镜头前说的一句话（最多十五个词），取自该条目旁白中的一个问题或有力论断，不要话题标签或表情符号。轮播图和引语图请省略此项。",
  // NarrationRetime
  "NarrationRetime\u0000": "给你收到的旁白句按各自的字数预算重写。只有这些句子会发生变化。",
  "NarrationRetime\u0000lines": "每个给定句子一项，顺序保持一致。",
  "NarrationRetime\u0000lines[].lineId": "句子的 id，与给定值完全一致。",
  "NarrationRetime\u0000lines[].text": "重写后的句子：含义、语气和事实保持不变，长度接近字数预算（误差约 15% 以内）。",
  // AdScript
  "AdScript\u0000": "根据广告简报撰写的广告脚本，保存为项目的故事。",
  "AdScript\u0000title": "广告的简短工作标题。",
  "AdScript\u0000content":
    "逐场展开的脚本：观众看到什么、旁白说什么以及屏幕上的文字，按简报时长配时（每秒约 2.5 个口语词）。它会保存为故事的新修订版本。",
  "AdScript\u0000notes": "给用户的简短说明：需要核实的主张、所做的选择。不属于脚本内容。",
  // StoryRewrite
  "StoryRewrite\u0000": "按编辑指令重写的故事版本。",
  "StoryRewrite\u0000content": "重写后的完整故事文本。它会保存为故事的新修订版本。",
  "StoryRewrite\u0000notes": "关于改动内容的简短说明。随结果一起返回，不属于故事内容。",
  // ChapterOutline
  "ChapterOutline\u0000": "把一个章节拆分为多个场景，暂不含分页；每个场景的页面将在后续步骤中规划。",
  "ChapterOutline\u0000chapterSummary": "本章发生的事情。非空时会替换章节的摘要。",
  "ChapterOutline\u0000openingState": "章节开始时的状况。",
  "ChapterOutline\u0000closingState": "章节结束时的状况。下一章的规划会收到它。",
  "ChapterOutline\u0000characterStateChanges": "到本章结束时角色发生的变化，每个角色一项。下一章的规划会收到它们。",
  "ChapterOutline\u0000locationStateChanges": "到本章结束时地点发生的变化，每个地点一项。",
  "ChapterOutline\u0000revealedFacts": "读者在本章了解到的事实，每条一项。下一章的规划会收到它们。",
  "ChapterOutline\u0000scenes": "本章的场景，按故事顺序排列；至少一个。每个都会成为本章的一个场景。",
  "ChapterOutline\u0000scenes[].title": "场景的简短标题。分页规划步骤会用这个标题来指代要规划的场景。",
  "ChapterOutline\u0000scenes[].summary": "场景中发生的事情。",
  "ChapterOutline\u0000scenes[].locationKey": "场景发生地点的 key。必须与提示中项目数据里的某个地点 key 匹配。",
  "ChapterOutline\u0000scenes[].time": "一天中的时间。",
  "ChapterOutline\u0000scenes[].weather": "场景中的天气。",
  "ChapterOutline\u0000scenes[].characterKeys": "出场角色的 key。每个都必须与提示中项目数据里的某个角色 key 匹配。",
  "ChapterOutline\u0000scenes[].purpose": "该场景对故事的作用。",
  "ChapterOutline\u0000scenes[].opening": "场景如何开场。",
  "ChapterOutline\u0000scenes[].progression": "场景如何发展。",
  "ChapterOutline\u0000scenes[].climax": "场景的高潮。",
  "ChapterOutline\u0000scenes[].ending": "场景如何结束。",
  "ChapterOutline\u0000scenes[].continuityNotes": "贯穿该场景必须保持一致的事项，每条一项。",
  "ChapterOutline\u0000scenes[].initialState": "场景开始时的连续性事实，按其涉及的人或物作为 key。",
  "ChapterOutline\u0000scenes[].finalState": "场景结束时的连续性事实，按其涉及的人或物作为 key。",
  "ChapterOutline\u0000scenes[].continuityDeltas": '场景期间发生的变化，每条一项，格式为 "谁：发生了什么变化"。',
  "ChapterOutline\u0000scenes[].beats": "场景的节拍，按顺序排列，每条一项。每个都会保存为该场景的一个故事节拍。",
  // ScenePages
  "ScenePages\u0000": "一个场景的页面，每页包含分格、分格规格和文字。",
  "ScenePages\u0000pages": "场景的页面，按阅读顺序排列；至少一页。",
  "ScenePages\u0000pages[].purpose": "该页对故事的作用。",
  "ScenePages\u0000pages[].pacing": "该页的阅读节奏。",
  "ScenePages\u0000pages[].visualEmphasis": "该页应引导读者注视的内容。",
  "ScenePages\u0000pages[].pageTurnHook": "吸引读者翻到下一页的钩子。",
  "ScenePages\u0000pages[].layoutTemplate":
    '提示中列出的某个版式模板 key，其分格数量需与本页相同。如果不适用，则使用该分格数量的默认版式。影视和竖屏项目始终使用 "full-page"。',
  "ScenePages\u0000pages[].panels": "该页的分格，按阅读顺序排列，1 到 5 个。",
  "ScenePages\u0000pages[].panels[].spec": "分格展示的内容。它会保存为分格的 spec，并驱动其图像提示。",
  "ScenePages\u0000pages[].panels[].spec.beat": "分格展示的单一瞬间，表现为一个可见动作。存储为分格的故事节拍。",
  "ScenePages\u0000pages[].panels[].spec.shotType": "画面涵盖场景的范围，从极大远景到细节特写。",
  "ScenePages\u0000pages[].panels[].spec.cameraAngle": "摄影机观察的角度。",
  "ScenePages\u0000pages[].panels[].spec.characters":
    "分格中可见的角色，需精确列出。无法与角色阵容匹配的角色会被丢弃。",
  "ScenePages\u0000pages[].panels[].spec.characters[].characterId": "角色在提示中项目数据里的 key（或 id）。",
  "ScenePages\u0000pages[].panels[].spec.characters[].expression": "角色的面部表情。",
  "ScenePages\u0000pages[].panels[].spec.characters[].pose": "角色的姿势。",
  "ScenePages\u0000pages[].panels[].spec.characters[].action": "角色正在做什么。",
  "ScenePages\u0000pages[].panels[].spec.characters[].outfit":
    "服装，仅在发生变化时填写。填写角色已有的某个服装名称（项目数据在 outfits 下列出）会让该角色从本分格起换上这套服装，包括参考图，直到填写另一套为止；其他内容则只描述本分格的着装。",
  "ScenePages\u0000pages[].panels[].spec.characters[].outfitScope":
    '在 outfit 中指定的服装要穿多久。"onward"（默认）：从本分格起直到指定另一套为止。"panel"：仅限本分格，之后角色会恢复之前的穿着（如洗澡后的浴巾、只在一个场景节拍里借来的外套）。',
  "ScenePages\u0000pages[].panels[].spec.characters[].position":
    "角色在画面中的位置。也用于让对话气泡的尾巴指向说话者。",
  "ScenePages\u0000pages[].panels[].spec.locationId":
    "分格地点在提示中项目数据里的 key（或 id）。省略则使用场景的地点。",
  "ScenePages\u0000pages[].panels[].spec.composition": "画面的焦点主体及其在画面中的位置。",
  "ScenePages\u0000pages[].panels[].spec.foreground": "前景中的内容；最好取自地点的关键特征。",
  "ScenePages\u0000pages[].panels[].spec.midground": "中景中的内容。",
  "ScenePages\u0000pages[].panels[].spec.background": "背景中的内容。",
  "ScenePages\u0000pages[].panels[].spec.lighting": "光源、方向和色温。必须符合项目的艺术方向。",
  "ScenePages\u0000pages[].panels[].spec.emotion": "分格的情绪；图像提示会将其作为氛围加入。必须符合项目的艺术方向。",
  "ScenePages\u0000pages[].panels[].spec.action": "分格的主要动作。当分格没有提示草稿中的动作时使用。",
  "ScenePages\u0000pages[].panels[].spec.continuityRequirements":
    "必须从前面分格明显延续的事实，每条一项。会加入图像提示。",
  "ScenePages\u0000pages[].panels[].spec.negativeSpace":
    "让画面保持留白以便后续添加文字的位置。每个有对话或旁白的分格都要规划；影视项目请省略。",
  "ScenePages\u0000pages[].panels[].spec.negativeSpace.area": "画面中需要留空的区域。",
  "ScenePages\u0000pages[].panels[].spec.negativeSpace.purpose": "该区域将放置的内容。",
  "ScenePages\u0000pages[].panels[].spec.propIds":
    "分格中出现的道具在提示中项目数据里的 key（或 id）。未知的 key 会被丢弃。",
  "ScenePages\u0000pages[].panels[].spec.dialogueIds": "留空。应用会用根据 `dialogue` 创建的对话气泡的 id 填充。",
  "ScenePages\u0000pages[].panels[].spec.narrationIds": "留空。应用会用根据 `narration` 创建的字幕的 id 填充。",
  "ScenePages\u0000pages[].panels[].spec.sfxIds": "留空。应用会用根据 `sfx` 创建的音效的 id 填充。",
  "ScenePages\u0000pages[].panels[].spec.height":
    '仅用于竖屏条漫：读者在该分格上停留的时间，决定其在条漫中的高度。"short" 阅读较快，"tall" 和 "very-tall" 会稍作停顿。其他格式会忽略此项。',
  "ScenePages\u0000pages[].panels[].spec.seam":
    "仅用于竖屏条漫：本分格与上方分格的衔接方式。章节的第一个分格不需要。其他格式会忽略此项。",
  "ScenePages\u0000pages[].panels[].spec.seam.kind":
    '"gap" 在分格之间露出背景（节拍转换）；"butt" 无缝相接（动作延续）；"bleed" 以硬边重叠；"dissolve" 以混合方式重叠；"fade" 让两侧边缘渐隐到某种颜色（场景、地点或时间变化）。',
  "ScenePages\u0000pages[].panels[].spec.seam.size":
    "以条漫宽度计的像素值：间隙大小、重叠深度或渐变带宽度。省略则根据所连接的分格自动确定。",
  "ScenePages\u0000pages[].panels[].spec.seam.color":
    '渐变经过的颜色，使用十六进制色值；仅 "fade" 使用。默认使用条漫背景色。',
  "ScenePages\u0000pages[].panels[].dialogue": "分格中的对话气泡，按阅读顺序排列；每个最多约 20 个词。影视项目请留空。",
  "ScenePages\u0000pages[].panels[].dialogue[].speaker":
    "说话者的角色 key；说话者不在画面中时留空。气泡的尾巴会指向该角色。",
  "ScenePages\u0000pages[].panels[].dialogue[].text": "气泡中的文字。",
  "ScenePages\u0000pages[].panels[].dialogue[].kind":
    "气泡样式：spoken（说出）、thought（内心）、shouted（喊出）或 whispered（低语）。",
  "ScenePages\u0000pages[].panels[].dialogue[].preferredQuadrant":
    "如果空间允许，气泡应放在分格中的哪个位置。省略则由应用选择。",
  "ScenePages\u0000pages[].panels[].narration": "分格的字幕文本，每条一项。可选。",
  "ScenePages\u0000pages[].panels[].sfx": "分格中绘制的音效，每条一项。影视项目请留空。",
  // PanelPromptDraft
  "PanelPromptDraft\u0000": "依据分镜的规划数据，为页面每个分镜编写的图像提示词分节。",
  "PanelPromptDraft\u0000panels": "页面每个分镜对应一条。",
  "PanelPromptDraft\u0000panels[].panelId": "本条对应的分镜 id，从提示词中的 panels 复制。未知 id 的条目会被忽略。",
  "PanelPromptDraft\u0000panels[].intent":
    "用一句话概括的故事瞬间。在图像提示词中作为该分镜的 intent 使用，替代 beat。",
  "PanelPromptDraft\u0000panels[].action": "每个角色一个可见的肢体动作，取其最清晰的瞬间。替代规格中的 action。",
  "PanelPromptDraft\u0000panels[].expression": "表现情绪的面部与肢体语言。",
  "PanelPromptDraft\u0000panels[].composition":
    "主体焦点、它在画面中的位置、景深以及视觉引导线。替代规格中的 composition。",
  "PanelPromptDraft\u0000panels[].lighting": "光源、方向和色温。替代规格中的 lighting。",
  "PanelPromptDraft\u0000panels[].continuity": "只列必须明显延续的事实，每项一条。会加入图像提示词的 continuity 列表。",
  // NarrationDraft
  "NarrationDraft\u0000": "章节的画外音旁白，每行对应它所配读的分镜。",
  "NarrationDraft\u0000lines":
    "按阅读顺序排列的旁白行。章节中至少 90% 的分镜必须有一行以其 panelId 对应，且总字数至少达到（分镜数 × 提示词要求的每分镜字数）的 70%；否则回答会被退回修复。",
  "NarrationDraft\u0000lines[].text": "朗读的台词：1-3 句，使用目标语言，不含标签或标记。",
  "NarrationDraft\u0000lines[].panelId": "该行所配读的分镜 id。必须是提示词中列出的分镜 id 之一。",
  // ImageDescription
  "ImageDescription\u0000": "对参考图像的描述，只涵盖被要求的那些方面。",
  "ImageDescription\u0000overview": "用一两句话概述整张图像。始终填写。",
  "ImageDescription\u0000style":
    "图像如何绘制，而不是画了什么。可作为项目的画风；其各字段随后会进入每张图像提示词的艺术指导。",
  "ImageDescription\u0000style.summary": "用一两句话描述画风。",
  "ImageDescription\u0000style.lineTreatment": "线条粗细与质感。",
  "ImageDescription\u0000style.colorPolicy": "色彩的使用方式。",
  "ImageDescription\u0000style.shading": "阴影的处理方式。",
  "ImageDescription\u0000style.detailLevel": "细节的多少。",
  "ImageDescription\u0000style.faceRendering": "面部的绘制方式。",
  "ImageDescription\u0000style.backgroundRendering": "背景的绘制方式。",
  "ImageDescription\u0000style.motionEffects": "动态的表现方式。",
  "ImageDescription\u0000style.contrast": "对比度水平。",
  "ImageDescription\u0000style.screenTones": "网点，如有。彩色项目会将其从提示词中去除。",
  "ImageDescription\u0000style.lighting": "该画风的光照方式。",
  "ImageDescription\u0000style.exclusions": '该画风明显避免的元素，每项一条。图像提示词会在 "Avoid" 下列出它们。',
  "ImageDescription\u0000style.photoreal":
    "当图像是照片或照片级渲染，而非绘制或绘画作品时为 true。图像提示词随后会要求实拍摄影。",
  "ImageDescription\u0000character":
    "最显著的人物，作为角色设定集。可用于创建角色。若图像未展示某字段，请留空，而不要臆测。",
  "ImageDescription\u0000character.genderPresentation": "角色的性别呈现方式，即绘制时应有的样子。",
  "ImageDescription\u0000character.ageRange": "表面年龄，最好用数值范围表示。",
  "ImageDescription\u0000character.height": "身高，最好相对于其他角色。",
  "ImageDescription\u0000character.build": "体型与骨架。",
  "ImageDescription\u0000character.faceShape": "脸型。",
  "ImageDescription\u0000character.skinTone": '肤色。图像提示词会在其后加上 "skin" 一词。',
  "ImageDescription\u0000character.eyes": "眼睛形状与颜色。",
  "ImageDescription\u0000character.eyebrows": "眉毛形状与颜色。",
  "ImageDescription\u0000character.nose": "鼻子形状。",
  "ImageDescription\u0000character.mouth": "嘴与嘴唇。",
  "ImageDescription\u0000character.hair": "准确的发色、长度和样式。",
  "ImageDescription\u0000character.facialHair": "胡须；没有时留空。",
  "ImageDescription\u0000character.distinctiveFeatures": "有助于区分该角色的可见特征，每项一条。",
  "ImageDescription\u0000character.wardrobe":
    '默认服装，含颜色与材质。它会成为角色的 "Default" 服装，在分镜未指定其他服装时绘制。',
  "ImageDescription\u0000character.accessories": "角色除衣物外佩戴的物品，每项一条。",
  "ImageDescription\u0000character.weapons": "角色携带的武器，每项一条；没有时为空。",
  "ImageDescription\u0000character.props": "角色通常携带的物件，每项一条。",
  "ImageDescription\u0000character.personality": "用几个词概括性格。与外貌分开保存，以免作为外观进入绘制。",
  "ImageDescription\u0000character.visualMannerisms": "性格如何体现在姿态与手势中；图像提示词会用它生成角色的参考表。",
  "ImageDescription\u0000character.defaultExpression": "分镜未另行说明时角色的表情。",
  "ImageDescription\u0000character.immutableTraits":
    '3-6 个简短、可见的身份标记，在每个分镜中都必须保持不变。图像提示词将它们列为 "never change"。切勿在此填入性格或剧情事实。',
  "ImageDescription\u0000character.outfitVariants":
    "角色在故事中穿着的其他服装。每套带有描述的服装都会成为角色的额外服装，与默认服装并列。",
  "ImageDescription\u0000character.outfitVariants[].name": "该套服装的简短名称。",
  "ImageDescription\u0000character.outfitVariants[].description":
    "该套服装的样子，含颜色与材质。无描述的服装不会被创建。",
  "ImageDescription\u0000character.summary": "用一两句话描述整体造型。",
  "ImageDescription\u0000outfit": "服装本身，细节足以将其重绘到另一个人物身上。",
  "ImageDescription\u0000outfit.summary": "用一两句话描述服装。",
  "ImageDescription\u0000outfit.details": "关于服装的具体要点，每项一条。",
  "ImageDescription\u0000location": "主体背后与周围的场景。可用于创建地点。",
  "ImageDescription\u0000location.kind": "这是何种场所：房间、建筑、街道、车内、风景等。",
  "ImageDescription\u0000location.architecture": "建筑风格、构造与材料。",
  "ImageDescription\u0000location.layout": "空间如何布局，以便从任意角度都能画得一致。",
  "ImageDescription\u0000location.palette": "该场所构成的色彩。",
  "ImageDescription\u0000location.lighting": "该场所典型的光线。当分镜的提示词草稿和规格都未指定光照时，回退使用它。",
  "ImageDescription\u0000location.atmosphere": "该场所给人的感觉。",
  "ImageDescription\u0000location.keyFeatures": "3-6 个让该场所易于辨认的特征；分镜图像会被要求展示它们。",
  "ImageDescription\u0000location.immutableTraits": "该场所在各图像之间绝不能改变的地方，每项一条。",
  "ImageDescription\u0000location.summary": "用一两句话描述该场所。分镜图像提示词用它来描述地点。",
  "ImageDescription\u0000lighting": "主光、阴影、时段以及图像所依据的色彩。",
  "ImageDescription\u0000lighting.summary": "用一两句话描述光照。",
  "ImageDescription\u0000lighting.details": "关于光照的具体要点，每项一条。",
  "ImageDescription\u0000composition": "镜头类型、机位角度、画面如何分割以及视线走向。",
  "ImageDescription\u0000composition.summary": "用一两句话描述构图。",
  "ImageDescription\u0000composition.details": "关于构图的具体要点，每项一条。",
  "ImageDescription\u0000mood": "图像承载的情感以及营造它的选择。",
  "ImageDescription\u0000mood.summary": "用一两句话描述氛围。",
  "ImageDescription\u0000mood.details": "关于氛围的具体要点，每项一条。",
  "ImageDescription\u0000props": "显著的物件、武器、家具和场景陈设。",
  "ImageDescription\u0000props.summary": "用一两句话描述道具。",
  "ImageDescription\u0000props.details": "关于道具的具体要点，每项一条。",
  "ImageDescription\u0000era": "图像所暗示的时代与文化背景，以及标示其时代的线索。",
  "ImageDescription\u0000era.summary": "用一两句话描述时代。",
  "ImageDescription\u0000era.details": "关于时代的具体要点，每项一条。",
  "ImageDescription\u0000pose": "草图或姿势图的布局：每个人物的姿势与画面位置，以及取景。",
  "ImageDescription\u0000pose.summary":
    "一句平实的描述，漫画分镜的构图可直接照用：人物、位置、朝向、姿势、镜头与角度。",
  "ImageDescription\u0000pose.figures": "每个人物一条，从左到右。",
  "ImageDescription\u0000pose.framing": "镜头类型、机位角度以及每个人物在画面中的可见程度。",
  "ImageDescription\u0000technique": "表面上的媒介与制作工艺。",
  "ImageDescription\u0000technique.summary": "用一两句话描述技法。",
  "ImageDescription\u0000technique.details": "关于技法的具体要点，每项一条。",
  "ImageDescription\u0000custom": "对调用者自己问题的回答，提示词包含该问题时提供；否则为空。",
  "ImageDescription\u0000uncertain": "无法从图像中判断的内容，每项一条。这比自信的猜测更好。",
  // PanelCheck
  "PanelCheck\u0000": "将一张生成的分镜图像与其应展示的角色进行核对。",
  "PanelCheck\u0000peopleCount":
    "可见的独立人物或类人形象数量，包括背景人物和部分露出的人物。数量与预期角色数不同即判定该分镜不匹配。",
  "PanelCheck\u0000expectedCharactersPresent": "图像中清晰可见的预期角色名称（按提示词中列出的）。",
  "PanelCheck\u0000missingCharacters": "图像中不存在的预期角色名称。只要有一条即判定该分镜不匹配。",
  "PanelCheck\u0000unexpectedPeople": "不属于预期角色的可见人物数量。大于零即判定该分镜不匹配。",
  "PanelCheck\u0000readableText":
    "仅当图像包含清晰可读的字母或词语（标牌、对话气泡、字幕、屏幕）时为 true。随核对结果一同保存。",
  "PanelCheck\u0000faces":
    "每一张清晰可见的脸，以占图像比例（0 到 1，从左上角起算）的方框表示。对话气泡会移出这些方框，其尾部指向说话者的脸。",
  "PanelCheck\u0000faces[].name": "这张脸所属的预期角色，按提示词中列出的名称，或 unknown。",
  "PanelCheck\u0000faces[].x": "脸部方框的左边缘，占图像宽度的比例。",
  "PanelCheck\u0000faces[].y": "脸部方框的上边缘，占图像高度的比例。",
  "PanelCheck\u0000faces[].width": "脸部方框的宽度，占图像宽度的比例。",
  "PanelCheck\u0000faces[].height": "脸部方框的高度，占图像高度的比例。",
  "PanelCheck\u0000notes": "其他值得记录的内容。随核对结果一同保存。",
  "PanelCheck\u0000aspects":
    '对提示词在 "Judge these aspects" 下列出的每个方面给出一项判定；未列出的方面请全部略去。未通过的方面会在分镜上标记，或在项目设置要求时重绘。',
  "PanelCheck\u0000aspects.identity": "面部、头发、眼睛和体型与每个预期角色的外貌说明相符。",
  "PanelCheck\u0000aspects.identity.ok": "仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。",
  "PanelCheck\u0000aspects.identity.note": "哪里不对，用几个词说明；ok 时为空。",
  "PanelCheck\u0000aspects.outfit": "每个预期角色都穿着其外貌说明中的服装。",
  "PanelCheck\u0000aspects.outfit.ok": "仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。",
  "PanelCheck\u0000aspects.outfit.note": "哪里不对，用几个词说明；ok 时为空。",
  "PanelCheck\u0000aspects.props": "列出的道具可见且与描述相符。",
  "PanelCheck\u0000aspects.props.ok": "仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。",
  "PanelCheck\u0000aspects.props.note": "哪里不对，用几个词说明；ok 时为空。",
  "PanelCheck\u0000aspects.location": "场景与所描述的地点相符。",
  "PanelCheck\u0000aspects.location.ok": "仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。",
  "PanelCheck\u0000aspects.location.note": "哪里不对，用几个词说明；ok 时为空。",
  "PanelCheck\u0000aspects.expression": "面部呈现要求的神情，以及该分镜的情绪。",
  "PanelCheck\u0000aspects.expression.ok": "仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。",
  "PanelCheck\u0000aspects.expression.note": "哪里不对，用几个词说明；ok 时为空。",
  "PanelCheck\u0000aspects.pose": "人物摆出严格姿势指南中的姿势。",
  "PanelCheck\u0000aspects.pose.ok": "仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。",
  "PanelCheck\u0000aspects.pose.note": "哪里不对，用几个词说明；ok 时为空。",
  "PanelCheck\u0000aspects.framing": "镜头类型和机位角度为所要求的那种。",
  "PanelCheck\u0000aspects.framing.ok": "仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。",
  "PanelCheck\u0000aspects.framing.note": "哪里不对，用几个词说明；ok 时为空。",
  "PanelCheck\u0000aspects.anatomy": "没有多余、缺失、融合或断裂的肢体、手或手指，也没有扭曲变形的脸。",
  "PanelCheck\u0000aspects.anatomy.ok": "仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。",
  "PanelCheck\u0000aspects.anatomy.note": "哪里不对，用几个词说明；ok 时为空。",
  "PanelCheck\u0000aspects.style": "绘制遵循所描述的画风。",
  "PanelCheck\u0000aspects.style.ok": "仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。",
  "PanelCheck\u0000aspects.style.note": "哪里不对，用几个词说明；ok 时为空。",
  "PanelCheck\u0000aspects.palette": "色彩遵循色彩指令（例如黑白或全彩）。",
  "PanelCheck\u0000aspects.palette.ok": "仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。",
  "PanelCheck\u0000aspects.palette.note": "哪里不对，用几个词说明；ok 时为空。",
  // ProjectConcept
  "ProjectConcept\u0000": "根据专家回复中的构想生成的新项目。项目创建前由你审核。",
  "ProjectConcept\u0000title": "项目标题。",
  "ProjectConcept\u0000logline": "一句话：谁想要什么，以及阻碍是什么。作为项目描述的第一行。",
  "ProjectConcept\u0000premise": "一段故事梗概：背景、主要角色、核心冲突及其利害关系，不含结局。",
  "ProjectConcept\u0000projectType": "项目属于何种类型的漫画。",
  "ProjectConcept\u0000format":
    '制作方式："comic"（带分镜的页面）、"film"（用于旁白视频的 16:9 镜头）或 "vertical"（滚动条漫）。',
  "ProjectConcept\u0000storyIdea":
    "将构想写成故事创意，尽可能保留回复中的内容。保存为项目的首个故事修订版，供进一步分析或开发。",
  // ProjectPremise
  "ProjectPremise\u0000": "来自专家回复的项目前提替换内容，会成为项目描述。",
  "ProjectPremise\u0000logline": "一句话概括：谁想要什么，以及阻碍是什么。",
  "ProjectPremise\u0000premise": "一段关于故事的描述：背景设定、主要角色、核心冲突及其利害关系，不包含结局。",
  // StoryOutline
  "StoryOutline\u0000": "来自专家回复的逐章大纲。会保存为 kind 为 outline 的新故事版本。",
  "StoryOutline\u0000title": "大纲版本的标题。留空表示无标题。",
  "StoryOutline\u0000chapters": "按故事顺序排列的章节，至少一个。",
  "StoryOutline\u0000chapters[].title": "章节标题。",
  "StoryOutline\u0000chapters[].summary": "本章发生的内容。",
  // BibleExtraction
  "BibleExtraction\u0000": "拟议的故事圣经：供用户审阅的事实与角色状态。应用之前不会保存任何内容。",
  "BibleExtraction\u0000facts": "设定事实陈述，每项一条。没有可添加的内容时为空。",
  "BibleExtraction\u0000facts[].kind":
    "该事实的主题：character、relationship、power、organisation、place、object、term 或 rule。",
  "BibleExtraction\u0000facts[].subject": "所涉及的对象，使用项目中相同的名称；若为适用于整个故事的规则则留空。",
  "BibleExtraction\u0000facts[].text": "事实内容，简短而具体。",
  "BibleExtraction\u0000facts[].fromChapter": "开始生效的章节（数字）；从一开始就生效则填 null 或省略。",
  "BibleExtraction\u0000facts[].untilChapter": "最后生效的章节；持续到结尾则填 null 或省略。",
  "BibleExtraction\u0000facts[].fixed": "仅对后续步骤绝不能违反的硬性规则填 true。",
  "BibleExtraction\u0000facts[].visual": "当它能在画面中看到、因而也会进入图像提示词时填 true。",
  "BibleExtraction\u0000states": "每位角色从故事某一时点起的状态，每次变化一项。",
  "BibleExtraction\u0000states[].character": "角色名称，必须与项目中完全一致。",
  "BibleExtraction\u0000states[].kind":
    "injury、look、outfit、item、location、rank、knowledge 或 other。后出现的 look、outfit、location 或 rank 会取代先前的；其他类型会保持到 untilChapter。",
  "BibleExtraction\u0000states[].text": "状态内容。",
  "BibleExtraction\u0000states[].fromChapter": "开始生效的章节编号；从一开始就生效则填 null 或省略。",
  "BibleExtraction\u0000states[].fromScene": "若在该章中途开始，则为章内场景编号（从 1 起）；否则填 null 或省略。",
  "BibleExtraction\u0000states[].untilChapter": "最后生效的章节；持续到结尾则填 null 或省略。",
  "BibleExtraction\u0000states[].outfit": "当 kind 为 outfit 时：匹配的该角色服装名称。否则填 null 或省略。",
  // TimelineExtraction
  "TimelineExtraction\u0000": "供用户审阅的拟议故事时间线，按故事内时间顺序排列。应用之前不会保存任何内容。",
  "TimelineExtraction\u0000events": "按故事世界内发生顺序排列的事件（闪回按其实际发生的时点放置），每项一条。",
  "TimelineExtraction\u0000events[].kind": "event，或 birth（用于可推算角色年龄的事件）。",
  "TimelineExtraction\u0000events[].title": "事件内容，简短。",
  "TimelineExtraction\u0000events[].description": "更详细的内容，可选。",
  "TimelineExtraction\u0000events[].when": "故事中对该时刻的称法，沿用原文用词；若未给出则留空。",
  "TimelineExtraction\u0000events[].day":
    "全篇统一刻度的故事日序号（越晚数值越大；可用小数表示小时），若文本无法推断则为 null。",
  "TimelineExtraction\u0000events[].chapter": "讲述该事件的章节编号；仅被提及的事件填 null。",
  "TimelineExtraction\u0000events[].scene": "该章内的场景编号（从 1 起），仅当明确划分为场景时填写；否则为 null。",
  "TimelineExtraction\u0000events[].characters": "参与者的名称，必须与项目中完全一致。",
  // LetteringTranslation
  "LetteringTranslation\u0000": "同一画面的译文版中，某章节另一种语言的对白文字。",
  "LetteringTranslation\u0000lines": "收到的每一行都要翻译，且各自的 ref 保持不变。",
  "LetteringTranslation\u0000lines[].ref": "该行对应的 ref（如 d1、c2…）。",
  "LetteringTranslation\u0000lines[].text": "译文，长度与原文大致相当，且不超过其 maxChars。",
  // VideoEditPlan
  "VideoEditPlan\u0000": "针对编辑者对视频的指令生成的时间线剪辑操作，应用前先展示供审阅。",
  "VideoEditPlan\u0000summary": "用一两句话说明这些剪辑的作用，或说明该指令为何无法执行。",
  "VideoEditPlan\u0000ops": "能实现该指令要求的最小剪辑集合。无法执行时为空。",
  "VideoEditPlan\u0000ops[].op": "pauses、holds、shot、card 或 scene_fades。",
  "VideoEditPlan\u0000ops[].chapter": "pauses、holds 或章节卡片：章节编号。null 表示整个视频。",
  "VideoEditPlan\u0000ops[].maxPauseMs": "pauses：停顿的最长时长，单位为 ms。",
  "VideoEditPlan\u0000ops[].pauseScale": "pauses：将所有停顿乘以该系数（0.7 表示缩短 30%）。",
  "VideoEditPlan\u0000ops[].holdMs": "holds：每个镜头自身的最短停留时间，单位为 ms；null 表示恢复为导出设置。",
  "VideoEditPlan\u0000ops[].panel": "shot：画格的 ref，必须与数据中完全一致。",
  "VideoEditPlan\u0000ops[].disabled": "shot：true 表示该画格不出现在视频中，false 表示正常播放。",
  "VideoEditPlan\u0000ops[].motion":
    "shot：镜头运动（auto、static、pan-left、pan-right、pan-up、pan-down、push-in、pull-out）。",
  "VideoEditPlan\u0000ops[].fade": "shot：auto、on 或 off。",
  "VideoEditPlan\u0000ops[].card": "card：intro、outro 或 chapter。",
  "VideoEditPlan\u0000ops[].title": "card：卡片标题；null 表示移除该卡片。",
  "VideoEditPlan\u0000ops[].subtitle": "card：标题下方的一行文字。",
  "VideoEditPlan\u0000ops[].seconds": "card：停留时长，1 到 15。",
  "VideoEditPlan\u0000ops[].on": "scene_fades：true 表示在场景切换处淡出到黑场。",
  // ContinuityReport
  "ContinuityReport\u0000": "在某一章节中发现的矛盾，以及对故事圣经每条固定规则的判定。",
  "ContinuityReport\u0000findings": "与圣经或相邻章节的每一处矛盾。没有矛盾时为空。",
  "ContinuityReport\u0000findings[].severity":
    "high（违反固定规则或明显错误）、medium（很可能错误）或 low（存疑或轻微）。",
  "ContinuityReport\u0000findings[].message": "用一句话指出涉及谁以及错在哪里。",
  "ContinuityReport\u0000findings[].where":
    "来自提示词的画格（p<page>.<panel>）或旁白行（n<number>）ref，或 'scene N'、'chapter'。",
  "ContinuityReport\u0000findings[].quote": "有问题的节拍、台词或对白，简短且逐字引用。",
  "ContinuityReport\u0000findings[].against": "所矛盾的圣经 ref（R1、F2、S4）；若矛盾来自相邻章节则为 null。",
  "ContinuityReport\u0000findings[].evidence": "该圣经条目的文本，或相邻章节的相关表述。",
  "ContinuityReport\u0000rules": "对提示词中每条固定规则（R<n>）各给出一个判定。",
  "ContinuityReport\u0000rules[].rule": "该固定规则的 ref。",
  "ContinuityReport\u0000rules[].verdict": "fail（此处已违反）、warn（可能违反）或 pass（成立或未涉及）。",
  "ContinuityReport\u0000rules[].note": "针对 warn 和 fail 给出简短的判定理由。",
};

/** The Chinese field docs of one schema, path by path. */
export function answerFieldDocsZh(schema: string, en: FieldDocs): FieldDocs {
  const out: FieldDocs = {};
  for (const [path, doc] of Object.entries(en)) {
    const zh = ZH[`${schema}\u0000${path}`];
    if (zh === undefined) {
      out[path] = doc;
      continue;
    }
    out[path] = typeof doc === "string" ? zh : [zh, doc[1]];
  }
  return out;
}

/** Every Chinese description, for the generated Chinese reference. */
export const ANSWER_FIELD_DOCS_ZH_TEXT: Readonly<Record<string, string>> = ZH;

/** Which operation asks for each answer, in Chinese. */
export const ANSWER_ASKED_BY_ZH: Record<string, string> = {
  StoryAnalysis: "**分析故事**——阅读故事并提出角色、地点、道具和章节。",
  StoryRewrite: "**改写故事**——按你的指示返回改写后的故事。",
  AdScript: "**撰写广告脚本**——根据简报写出广告脚本，保存为项目的故事。",
  ChapterOutline: "**规划章节**，第一个问题——章节的场景，在页面之前。",
  ScenePages:
    "**规划章节**，每个场景一个问题——该场景的页面与分镜。影片项目中它们是镜头，竖向条漫中每页一个分镜并带高度与接缝。",
  PanelPromptDraft: "**准备页面提示词**——为图像模型准备的逐分镜提示词文本。",
  NarrationDraft: "**生成旁白**——旁白台词，绑定到分镜。",
  NarrationLintReport: "**旁白 QA → AI 检查**——重复含义、重复解释的事实，以及只描述画面的台词。",
  StoryCoverageMap: "**故事 → 覆盖检查**，原文每个部分一个问题——哪些场景讲述每个段落，及其权重。",
  NarrationFix: "**旁白 QA → 修复标记项**——只改写被标记的台词，应用前以差异展示。",
  SocialCopy: "**再创作 → 撰写标题与文案**——为计划中的每个 Short、预告、先导、轮播和引用图写社交标题与文案。",
  NarrationRetime: "**时序：压缩或扩展旁白**——你在章节时序视图中选中的台词，按各自词数预算改写。",
  ImageDescription: "**描述图像**——参考图展示了什么，按你要求的方面。请附上图像。",
  PanelCheck: "**检查分镜**——对照角色检查已完成画面的一致性。请附上图像。",
  YoutubePackage: "**撰写 YouTube 包**——标题、描述、标签、置顶评论与缩略图标题。",
  ProjectConcept: "**从专家回复新建项目**——提炼为标题、前提与故事创意。",
  ProjectPremise: "**用作项目前提**——为项目描述提炼一句简介和前提。",
  StoryOutline: "**保存为大纲**——把回复中的章节保存为大纲故事修订。",
  BibleExtraction: "**从故事提取圣经**——从章节中提出故事圣经事实和角色状态，供审阅。",
  TimelineExtraction: "**从故事提取时间线**——按故事时间顺序提出事件，含日期与出生，供审阅。",
  LetteringTranslation: "**翻译文字**——一章的对话气泡和字幕在另一种语言中的版本，用于翻译版。",
  VideoEditPlan: "**时序 → 用文字编辑**——把你的视频指示变成时间线编辑，列出供勾选、修改或拒绝。",
  ContinuityReport: "**检查连续性**——一章与故事圣经及相邻章节的矛盾，以及每条固定规则的判定。",
  AgentPlan: "**代理 → 开始**——项目代理针对你的目标的计划，执行前展示供批准。",
  AgentStep: "**代理**，已批准计划的每一步——下一次工具调用，或带总结的完成。",
};

/** The commented interface's fixed wording, in Chinese. */
export const INTERFACE_LABELS_ZH = {
  between: (lo: number, hi: number, unit: string) => `介于 ${lo} 与 ${hi} 之间${unit}。`,
  atLeast: (lo: number, unit: string) => `至少 ${lo}${unit}。`,
  atMost: (hi: number, unit: string) => `最多 ${hi}${unit}。`,
  chars: " 个字符",
  items: " 项",
  mustMatch: (pattern: string) => `必须匹配 /${pattern}/。`,
  defaultsTo: (value: string) => `可选——省略时默认 ${value}。`,
  optional: "可选——可以省略。",
  noDescription: "（无说明）",
  example: "@example",
};
