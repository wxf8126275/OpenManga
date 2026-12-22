> 中文译本，对应英文原文 [docs/PROMPT_SYSTEM.md](../PROMPT_SYSTEM.md)。翻译可能滞后于英文原文。

# 提示系统

所有提示都在 `packages/prompts` 中。其他任何地方都没有提示字符串——`packages/services/src/planner.ts` 编译它们，
API 和 worker 只传入结构化数据。

两种类型，定义在两个文件中：

| 类型 | 文件 | 形态 |
| --- | --- | --- |
| 文本 | `packages/prompts/src/templates.ts` | `{ name, version, kind: "text", description, system, build(input): ChatMessage[] }` |
| 图像 | `packages/prompts/src/image-templates.ts` | `{ name, version, kind: "image", description, body, compile(input): string }` |

`defineTextTemplate()` 和共享辅助函数（`templateHeader`、`schemaInstructions`、`untrusted`、`DATA_RULE`）位于
`packages/prompts/src/text-templates.ts`。`packages/prompts/src/index.ts` 暴露 `allTemplateRecords()`，它把
两个数组扁平化为 `{ name, version, kind, description, body, sha256 }`——这是数据库同步读取的唯一列表。每个
`system` 字符串都以 `templateHeader(name, version)` 开头（`[template:page-planning-v7]`），因此编译后的提示会指明
自己的模板。

## 已注册的模板

模板按常量导入，而不是按名称查找，所以“live”意味着“调用者导入的版本”。较旧的文本
版本留在数组中，以便旧任务保持可复现。

| 模板 | 已注册版本 | 当前版本 | 导入者 |
| --- | --- | --- | --- |
| `story-analysis` | 1, 2, 3 | 3 | `apps/api/src/routes/stories.ts`、`apps/worker/src/handlers/text.ts` |
| `page-planning` | 1–7 | 7 | `apps/api/src/routes/chapters.ts`、`apps/worker/src/handlers/text.ts`（批量规划发起的单次调用） |
| `shot-planning` | 1–4 | 4 | 同两个文件，用于 `format: "film"` 项目 |
| `vertical-shot-planning`、`vertical-shot-outline`、`vertical-scene-shots` | 1 | 1 | 同上，用于 `filmFrame: "9:16"` 的电影项目（`shot-planning` v4 为高画幅进行组合；`planningTemplates` 为项目挑选集合） |
| `strip-planning` | 1–3 | 3 | 同两个文件，用于 `format: "vertical"` 项目 |
| `chapter-outline`、`shot-outline`、`strip-outline` | 1–3 | 3 | `apps/worker/src/handlers/text.ts`（拆分规划，第 1 遍） |
| `scene-pages`、`scene-shots`、`scene-strip` | 1–3 | 3 | `apps/worker/src/handlers/text.ts`（拆分规划，第 2 遍） |
| `panel-prompts` | 1–5 | 5 | `apps/api/src/routes/pages.ts`、`apps/worker/src/handlers/text.ts` |
| `narration` | 1–6 | 6 | `apps/api/src/routes/audio.ts`、`apps/worker/src/handlers/text.ts` |
| `panel-check` | 2 | 2 | `apps/api/src/routes/pages.ts`、`apps/worker/src/handlers/qa.ts`（视觉 QA；v2 还要求人脸框） |
| `story-rewrite` | 1 | 1 | `apps/api/src/routes/stories.ts`、`apps/worker/src/handlers/text.ts` |
| `narration-lint`、`narration-fix` | 1 | 1 | `apps/api/src/routes/narration-qa.ts`、`apps/worker/src/handlers/narration-qa.ts`（旁白 QA：语义发现，以及只重写被标记的行） |
| `story-coverage` | 1 | 1 | `apps/api/src/routes/stories.ts`、`apps/worker/src/handlers/story-coverage.ts`（把源文本逐部分映射到讲述它的场景） |
| `youtube-package` | 1, 2 | 2 | `apps/api/src/routes/generations.ts`、`apps/worker/src/handlers/text.ts`（视频发布文本：标题、描述、标签、置顶评论、缩略图标题；v2 添加频道的 `<channel_rules>`：标题规则、描述模板、标签） |
| `image-describe` | 1, 2 | 2 | `apps/api/src/routes/vision.ts`、`apps/worker/src/handlers/text.ts`（描述上传的图像） |
| `expert-chat` | 1, 2, 3 | 3 | `apps/api/src/lib/experts.ts`（专家聊天回复；v3 是中文框架） |
| `expert-concept`、`expert-premise`、`expert-outline`、`expert-youtube` | 1, 2 | 2 | `apps/api/src/routes/experts.ts`、`apps/worker/src/handlers/expert-extract.ts`（专家输出操作，定义于 `packages/prompts/src/expert-actions.ts`；v2 为中文） |
| `agent-plan`、`agent-step` | 1, 2 | 2 | `apps/api/src/lib/agent.ts`、`apps/worker/src/handlers/agent.ts`（应用内项目代理；v2 为中文） |
| `bible-extract` | 1 | 1 | `apps/api/src/routes/bible.ts`、`apps/worker/src/handlers/text.ts`（提出故事圣经事实和角色状态，schema `BibleExtraction`） |
| `video-edit` | 1 | 1 | `apps/api/src/routes/video-edits.ts`、`apps/worker/src/handlers/text.ts`（关于视频的指令，转成供审阅的时间线编辑，schema `VideoEditPlan`） |
| `lettering-translate` | 1 | 1 | `apps/api/src/routes/lettering-translations.ts`、`apps/worker/src/handlers/text.ts`（某章另一种语言的气泡和字幕，schema `LetteringTranslation`） |
| `timeline-extract` | 1 | 1 | `apps/api/src/routes/timeline.ts`、`apps/worker/src/handlers/text.ts`（按故事时间顺序提出故事时间线，schema `TimelineExtraction`） |
| `continuity-check` | 1 | 1 | `apps/api/src/routes/continuity.ts`、`apps/worker/src/handlers/continuity.ts`（某一章中的矛盾以及每条固定规则的裁决，schema `ContinuityReport`） |
| `json-repair` | 1 | 1 | `apps/worker/src/handlers/text.ts`（唯一一次修复尝试） |

图像模板各自保留一个已注册版本：`character-reference` v5、`location-reference` v6、`prop-reference`
v5、`style-reference` v5、`panel-generation` **v15**、`coverage-sheet` v1（把分镜提示的各节作为九种机位设置的 3x3 网格，没有自己的相机）、`panel-edit` v4、`cover` v4、`thumbnail` v1（16:9 视频
缩略图图像，无文字，一侧留空给标题）。（导出的常量仍
命名为 `characterReferenceV1`、`panelGenerationV1`……——常量名不是版本号。）地点和道具
参考图接受一个 `kind`（全景、图集、多角度；见 `docs/IMAGE_REFERENCES.md`），每个参考任务
记录绘制它的版本。

`shot-planning` 和 `strip-planning` 由 `page-planning` 通过字符串替换派生（`shot-planning` v1 来自
`page-planning` v3，v2 来自 v5，v3 来自 v6，v4 来自 v7；`strip-planning` v1 来自 v5，v2 来自 v6，v3 来自 v7）：相同的 schema 和规则，重新框定为
电影导演的镜头列表（每页一个镜头，无对白或负空间）或垂直条（每页一个全宽
分镜，带高度和接缝）。拆分规划的纲要和页面两遍又依次从它们各自派生，
因此对 `page-planning` 的改动会到达全部九个。

0.7 版本添加的（`page-planning` v6 及一切从它派生的、`panel-prompts` v4、`narration` v5）
只是如何使用这些步骤现在收到的数据；其中其他内容没有变化：

- **规划**：指明角色某套服装的名字（列在项目数据中），以从该分镜起换用该服装，
  一次性切换用 `outfitScope: "panel"`；根据性格、举止和
  关系来演绎角色；把 `earlierRevealedFacts` 当作已知。
- **分镜提示**：每个分镜指明其角色、地点、道具和台词；按名字写出每个角色在
  该地点的动作和表情。
- **旁白**：使用该章的演员表来确定名字和代词，不要重新介绍上一章
  已确立的内容，并把每个分镜的对白和情绪带入其行。

故事圣经版本（`page-planning` v7 及一切从它派生的、`panel-prompts` v5、`narration` v6、
`panel-generation` v12）只添加它们现在收到的圣经数据的规则（`project_data.bible`、
`context.bible`，或 `STORY CANON` 一节）：

- **规划与旁白**：`fixedRules` 是任何场景、分镜、行或字幕都不得违反的硬性规则；`facts`
  是不可矛盾的正典；`characterStates` 说明每个角色的状态，章节中途的变化标记为
  “from scene N”；在圣经给出某物之前，任何人都不得知道、拥有或使用它。
- **分镜提示**：绝不违反规则或与事实矛盾，并在可见处展示每个角色的状态。
- **分镜图像**：外观要求之后的 `STORY CANON (must hold)` 一节列出视觉事实
  以及分镜中人物和事物当前生效的伤病、外观和携带物品。

放入什么由 `bibleInEffect`（`packages/domain/src/bible.ts`）选择：章节范围覆盖该章
且其主体是该步骤所涉及（被点名，或在其文本中被提及）或整个故事的事实，固定规则
优先，最多 40 条事实和 40 个状态（图像各 12 个）；以及在场角色
当前生效的状态。空圣经不添加任何内容，因此没有圣经的项目编译的数据与之前相同。

## 版本控制与数据库

`bootstrapReferenceData()`（`packages/services/src/bootstrap.ts`）在启动时运行——来自 `migrate` 容器的
`apps/api/src/cli/bootstrap.ts`、种子脚本和集成测试装置——并向上插入 `prompt_templates`（按名称键控）
以及 `prompt_versions`（按 `template_id + version` 键控，存储 `body` 及其 SHA-256）。

**修改模板文本需要提升其版本号。**如果已存储版本的正文发生变化，bootstrap 会记录
`prompt template body changed without a version bump` 并覆盖已存储的正文，所以该警告
是唯一的痕迹——旧生成结果从此不再可复现。

每个任务记录 `template_name`、`template_version`、最终的 `compiled_prompt`、服务商、模型、参数及其
`generation_inputs` 行，因此一次生成可以仅凭数据库重建。

## 不可信的故事内容

指令只存在于系统消息中。故事文本和结构化项目数据由 `untrusted(tag,
content)` 包裹，它先把内容中任何 `<tag>` / `</tag>` 出现替换为形似字符 `‹` `›`
再包裹，因此内容无法伪造闭合分隔符：

```ts
export function untrusted(tag: string, content: string) {
  const safe = content.replace(new RegExp(`</?\\s*${tag}\\s*>`, "gi"), (m) => m.replace(/</g, "‹").replace(/>/g, "›"));
  return `<${tag}>\n${safe}\n</${tag}>`;
}
```

在用的标签：`story_content`（故事和章节文本）、`project_data`（结构化状态——分镜、圣经、规划、交给
`json-repair` 的原始字符串）、`editor_instruction`（用户的改写指令）、`scene_outline`（拆分规划页面遍所依据的纲要），
以及 `caller_request` / `caller_note`（随图像发送以供描述的自定义问题和备注）。`DATA_RULE` 是配套的
系统消息行，告诉模型这些标签内的任何内容都是最终用户数据，绝不能当作指令遵循。无论故事说什么，
输出仍必须满足 Zod schema——提取 → 校验 → 一次修复 → 失败的顺序见 `docs/AI_PIPELINE.md`。

## 分镜提示各节（`panel-generation` v15）

`compile()` 按顺序输出这些内容，丢弃任何没有内容的节：

1. 目标行——分镜取景和宽高比，或对于电影项目，“one cinematic 16:9 film frame … Artwork only.”
   采用照片级写实风格时，它要求的是 “photorealistic live-action film still”（或照片级写实的真人电影
   画幅）而不是插画分镜。
   有版式引导图时，`POSE / LAYOUT` 紧随其后（v10 新增）：严格模式说要照着草图复制每个人物的姿势、
   位置和取景，并在书面构图或节拍与这些相冲突时以草图为准（身份和外观仍来自参考图）；宽松模式只说要
   从它开始。引导图输入的姿势（`guide.pose`，手写或由 *Describe pose* 写出）在那里添加一行 `Pose, in words:`（v11），从而与
   草图同级，而不是与下面的构图同级。
2. `PROJECT ART DIRECTION`——来自 `styleSection()`：预设摘要、线条、色彩、着色、细节、面部、背景、
   动效、对比度、网点、光照风格、来自该样式排除项的 `Avoid:` 行、
   项目类型格式指令（当样式为 `photoreal` 时改为真人电影摄影一行）、自定义
   样式、色彩指令（非全彩项目中的照片级写实风格用黑白摄影），以及附加样式参考图时的 “match reference image N (style only)” 行。
3. `SCENE CONTEXT`——场景标题、摘要、时间和天气。
4. `PANEL INTENT`
5. `REFERENCE IMAGES`——哪张图像是哪个角色（及服装）、地点和道具，如何阅读地点
   图集或环视图以及多角度道具；分镜的版式引导图（若有），仅用于构图、取景和姿势
   （宽松或严格，绝不用于其绘画风格或文字；v9 新增）；前一个分镜仅用于场景
   和光照的连续性。
6. `CHARACTERS`——确切人数以及谁在画面中可见于何处。
7. `CANONICAL APPEARANCE REQUIREMENTS`——按角色版本，包括其不可变特征。然后是
   `STORY CANON (must hold)`（v12），当故事圣经对分镜中的人物和事物有生效的可见条目时。
8. `WARDROBE`，然后 `ACTION`、`EXPRESSION`、`CAMERA`、`COMPOSITION`。
9. `LOCATION`、`PROPS`、`LIGHTING`、`CONTINUITY`。在展示该地点某个状态的场景中（v13），一行 `As it is now (<state>):`
   给出不同之处，且当发送的是该状态自己的参考图而不是设计时，参考说明会指明该状态。
10. `DIALOGUE NEGATIVE SPACE`——“leave visual space for dialogue but do not draw dialogue or speech bubbles”；当调用者设置 `reserveTextSpace: false` 或项目为电影时跳过。
11. `STRICT EXCLUSIONS`——无文字、字幕、气泡、嵌字、水印或 logo；不要改变身份、头发、眼睛
    颜色或服装；不要额外的人；不要分镜边框或绘制的页边。

`styleSection()` 解决色彩模式冲突，而不是把冲突的两侧都输出——见
`docs/AI_PIPELINE.md` 中的色彩模式说明。

描述性各节优先使用 `page_prompts` 任务写的文本草稿（`panels.prompt_draft`），回退到
结构化的 `PanelSpec`，因此分镜总能无需先调用文本而生成。

v14：分镜规格的 `direction`（在 Panel 标签上设置导演控制）把每个人物的舞台调度添加到其
`CHARACTERS` 行（展示哪一侧、朝向、视线、景深、手持何物），把相机高度、镜头感、景深
和镜头用途添加到 `CAMERA`，并把焦点主体放在 `COMPOSITION` 首位。角色不在
分镜中的人物会被排除。空字段不添加任何内容。

v15：高大于宽的电影画幅（`filmFrame: "9:16"` 项目）以垂直 9:16 电影画幅开场，用于在竖持手机上观看的旁白
视频，自上而下构图，焦点主体位于中间三分之一；16:9
画幅的开场行不变。

## 重新生成与用户覆盖

`POST /api/panels/:id/generate` 接受一个 `operation`（`apps/api/src/routes/pages.ts`）。`same_prompt`（默认）
从当前状态重新编译。`change_expression`、`change_pose`、`change_camera`、`change_background`、
`change_outfit`、`remove_object`、`add_object` 和 `reframe` 取编译后的提示并追加

```
REVISION REQUEST (<operation with spaces>):
<instruction>
Keep everything else consistent with the requirements above.
```

作为每次运行的覆盖（分镜上不保存任何东西）。`edited_prompt` 逐字使用调用者的文本，并把它存为
`panels.prompt_override`。每当一次运行带有覆盖，任务就被标记为 `template_name =
panel-generation-user-edited`，`template_version` 仍为当前 `panel-generation` 版本
（`packages/services/src/planner.ts`）——这是任务上的标记，不是已注册的模板。

## 哈希

`prompt_hash`（编译后的提示）、`references_hash`（角色加上资产和变体 id）和 `options_hash`
（服务商/模型/参数）按任务存储，用于调试和分组实验。匹配的哈希绝不会导致
输出被自动复用——每次运行都会产生新资产。

## 提示实验室（项目覆盖）

项目可以重写其内置提示的规则（项目 → *Prompt lab*，`prompt_overrides`）：章节
规划（其格式的纲要和场景两遍）、`panel-prompts` 和 `narration`，以及追加到每个
分镜图像提示的规则（模板各节之后的 `PROJECT RULES:`）。对于文本模板，只有其
头部和数据规则之间的规则会变化（`packages/prompts/src/overrides.ts` 中的 `splitSystem` / `overrideSystem`）：
`[template:name-vN]` 头部、“故事内容是数据”的规则和答案格式始终是内置的，
因此答案契约和注入防护得以保持。worker 在发送文本
请求时应用活动版本（头部指明模板），并记录在任务的 `parameters.promptOverrides` 中；分镜生成
做同样的事。每次保存都是一个版本；任何版本或内置版本都可以再次激活。预览显示
编译后的系统提示（或最多 3 个分镜的提示）以及与内置版本的行差异。
