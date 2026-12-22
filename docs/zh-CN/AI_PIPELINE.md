> 中文译本，对应英文原文 [docs/AI_PIPELINE.md](../AI_PIPELINE.md)。翻译可能滞后于英文原文。

# AI 流水线

| 阶段 | 任务类型 / 队列 | 模板（当前版本） | 输出 |
| --- | --- | --- | --- |
| 故事分析 | `story_analysis` / text-ai | `story-analysis` v3 | `StoryAnalysis` → 审核 → 应用后创建角色/版本/别名/服装、地点、道具、章节；在已经拥有这些内容的项目上，它是增量的（现有章节保留其页面，新章节被插入，不删除任何内容；`GET /api/story-analyses/:id/diff` 先显示变更） |
| AI 改写 | `story_rewrite` / text-ai | `story-rewrite` v1 | 一行新的 `story_revisions` |
| 章节规划 | `chapter_plan` / text-ai | 先 `chapter-outline` v3，然后每个场景一次 `scene-pages` v3（影片项目用 `shot-outline`/`scene-shots`，9:16 项目用 `vertical-shot-outline`/`vertical-scene-shots`，竖屏长条用 `strip-outline`/`scene-strip`）；批量运行则用 `page-planning` v7、`shot-planning` v4 或 `strip-planning` v3 做一次调用 | `ChapterPlan` → 场景、节拍、页面（布局模板）、分镜、分镜规格、气泡和音效（开启自动放置时一次性放置，否则保留在分镜上，供 Editor → Lettering → Letter from plan 放置，放在分镜规划好的负空间中）、旁白字幕、章节记忆 |
| 分镜提示词准备 | `page_prompts` / text-ai | `panel-prompts` v5 | 每个分镜的提示词草稿分段（`panels.prompt_draft`，状态 `prompt-ready`） |
| 旁白文本 | `narration_text` / text-ai | `narration` v6 | 旁白台词 → TTS 片段 |
| 参考图 | `character_reference` … `style_reference` / image-generation | `character-reference`、`prop-reference` v5、`location-reference` v6（地点和道具接受一种 kind：全景、图集、多角度；地点则用其某个状态，从已批准的设计绘制）、`style-reference` v5 | 全分辨率标准资产 + 一行草稿 `reference_assets` |
| 分镜画面 | `panel_generation` / image-generation | `panel-generation` v15 | 一个新的 `panel_art` 资产，在分镜上激活 |
| 模型对比 | `panel_generation` / image-generation，每个模型一个任务，带 `parameters.compare` | `panel-generation` | 每次运行的画作保留为一个版本（不激活），并且在不影响分镜自身检查的情况下接受检查；选中的那个成为当前画面（`/api/panels/:id/compare`） |
| 覆盖图集 | `coverage_sheet` / image-generation | `coverage-sheet` v1 | 一张图片，用九种机位呈现一个分镜的时刻（是 `source_image` 资产，不是分镜画面）；选中的格子成为严格的布局参考，带有其机位的镜头类型和角度（`POST /api/coverage-sheets/:jobId/use`） |
| 图像工具 | 修复、重新打光、背景、上色、表情和外扩用 `panel_edit` / image-edit；放大、线稿和调色板不用 | `panel-edit` v4，带工具的指令和为其制作的蒙版（整张图，或外扩时更宽画布的新区域） | 一个新的 `panel_art` 版本，并设为激活；`POST /api/panels/:id/tools` |
| 蒙版编辑 | `panel_edit` / image-edit | `panel-edit` v4 | 一个新的 `panel_art` 资产，设置了 `parent_asset_id` |
| 封面 | `cover` / image-generation | `cover` v4 | 封面画作（标题由应用合成） |
| 视频缩略图 | `thumbnail` / image-generation | `thumbnail` v1 | 不带文字的 16:9 画作，保存为 `settings.thumbnail`；标题由应用合成 |
| 分镜 QA | `panel_check` / text-ai | `panel-check` v2 | 来自视觉模型的 `panels.qa` 判定和人脸框（可选加入） |
| 旁白计时 | `narration_retime` / text-ai | `narration-retime` v1 | `NarrationRetime`：所选的台词逐条改写到字数预算内，保留在任务上直到用户应用（`docs/VIDEO_EXPORT_REFERENCE.md`，计时遍次） |
| 社交文案 | `social_copy` / text-ai | `social-copy` v1 | `SocialCopy`：每个再利用条目一个标题和说明文字，按 id 写入 `settings.repurpose.items`（只写所要求的条目） |
| 旁白 QA | `narration_lint` / text-ai | `narration-lint` v1 | `NarrationLintReport` 作为该章的 `narration_findings`（来源 `ai`）存储 |
| 音频检查 | `audio_check` / text-ai | —（无模型） | 测量出的录音和章节响度，作为 `narration_findings`（来源 `audio`）存储 |
| 旁白导入 | `narration_import` / text-ai | —（本地 Whisper） | 在别处录制的录音被切分成它所朗读的片段，每个都是 provider 为 `import` 的录音（见*导入的旁白*） |
| 旁白修复 | `narration_fix` / text-ai | `narration-fix` v1 | `NarrationFix` 与所标记的台词核对，以修改前/后的建议形式返回在任务结果中；仅在用户确认时应用 |
| 故事覆盖 | `story_coverage` / text-ai | `story-coverage` v1 | 源文本每一部分一个 `StoryCoverageMap`；发现和份额由它们计算并保留在任务结果中 |
| YouTube 包 | `youtube_package` / text-ai | `youtube-package` v2 | `YoutubePackage`（标题、描述、标签、置顶评论、缩略图标题）保存到 `settings.youtubePackage`，可在此编辑 |
| 故事圣经提取 | `bible_extract` / text-ai | `bible-extract` v1 | 任务结果中的 `BibleExtraction`（建议的事实和角色状态）；仅在用户应用审核后的列表时保存（见故事圣经） |
| 用文字编辑视频 | `video_edit` / text-ai | `video-edit` v1 | `VideoEditPlan` 在任务结果中按 id 转换为审核后的编辑（`VideoEditOp`，每个都带有它将改变什么）；仅在用户应用勾选或修改过的编辑时应用（`POST /api/projects/:projectId/video-edits/:jobId/apply`） |
| 文字排版翻译 | `lettering_translate` / text-ai | `lettering-translate` v1 | 该章该语言的 `LetteringTranslation` → `lettering_translations`（手工编辑保留）；页面渲染和导出时带有 `language` 的文字 |
| 故事时间线提取 | `timeline_extract` / text-ai | `timeline-extract` v1 | 任务结果中的 `TimelineExtraction`（按故事时间顺序排列的建议事件，带有故事天数、出生和讲述它们的章节）；仅在用户应用审核后的列表时保存（见故事时间线） |
| 连续性检查 | `continuity_check` / text-ai | `continuity-check` v1 | `ContinuityReport` → `continuity_findings`（该章未解决的发现被替换），以及任务结果上每条固定规则的判定 |
| 专家输出动作 | `expert_extract` / text-ai | `expert-concept`、`expert-premise`、`expert-outline`、`expert-youtube` v1 | 任务结果中的 `ProjectConcept`、`ProjectPremise`、`StoryOutline` 或 `YoutubePackage`，仅在用户确认时应用（见专家） |

旁白合成和导出是独立的任务族（`tts` 队列上的 `audio_jobs`，`export` 队列上的 `export_jobs`）；队列表见 `docs/ARCHITECTURE.md`，模板见 `docs/PROMPT_SYSTEM.md`。

任务在图像被删除后仍保留其行、编译后的提示词和成本：生成历史随后把输出显示为已删除（`outputDeleted`），而不是图片，并且在图像仍在回收站时，任务的页面提供 **Restore image**。

一次分镜生成按以下顺序附加，最多八个：已批准的角色参考图（每张后跟所穿服装的参考图）、地点、道具、项目风格、分镜的**布局草图**（用户上传或绘制的草图或姿态，role 为 `layout_guide`，始终获得一个槽位），最后是场景中前一个分镜，仅用于连续性。提示词会命名每一项；草图仅用于读取构图、取景和姿态（`loose` 或 `strict`），绝不用于风格或身份，蒙版编辑会将其排除。它也是唯一以大尺寸发送的参考图：一张适配 1024 像素的无损 PNG，而不是 192×288 的衍生图，因为姿态存在于细线条中。在严格模式下，目标行之后紧接着的 `POSE / LAYOUT` 段说明草图在姿态、位置和取景上优先于文字构图。细节和顺序的理由见 `docs/IMAGE_REFERENCES.md`。

视频缩略图（`POST /api/projects/:projectId/thumbnail`，请求体与封面相同，外加 `side: left|right`）绘制 16:9 画作，并使该侧保持暗色和干净。标题和副标题仍是 `settings.thumbnail` 中的文本，`GET /api/projects/:projectId/thumbnail.png` 在请求时合成它们（默认宽 1280 像素），因此改写标题或把它移到另一侧不花分文。它绝不替换封面。YouTube 包的缩略图标题在同一画作上并排预览（Exports → YouTube package → *Thumbnail variants*，每个都有 *Use* 和全尺寸下载），包的导出会把每一个作为独立图片放在 `thumbnails/` 下，紧邻 `titles.txt` 中的每个标题选项：可供比较或 A/B 测试的标题和缩略图变体，零图像成本。

YouTube 包（`POST /api/projects/:projectId/youtube-package`，与任何文本步骤一样支持 `ai` 和 `batch`；应用中的 Exports → YouTube package）根据项目的标题、描述、章节摘要和角色阵容，以及当前的缩略图标题来撰写发布文案。结果保存到 `settings.youtubePackage` 并在此编辑；任务不保留副本。项目的 `settings.youtubeRules`（Settings → Thumbnail & YouTube text，通常来自其频道配置）会作为 `<channel_rules>` 一起发送：标题遵循的 `titleRules`、其固定文本被保留而 `{hook}` 和 `{summary}` 由模型撰写的 `descriptionTemplate`（`{title}` 和 `{author}` 由 worker 先填入），以及 `tags`，worker 会按原样把其放在每个包的最前面。跨多个章节的视频渲染还会写入 `<name>.chapters.txt`，每章一行 `m:ss Chapter N: title`，第一行固定为 `0:00`。`youtube_package` 导出不进行 AI 调用：它把同一范围最新的完整视频（绝不是部分渲染或页面选择渲染；连同其 `.srt` 和 `.chapters.txt`）、合成后的缩略图（如果有）以及文本文件打包，并把章节行追加到描述中。如果文本尚未撰写或尚未渲染任何视频，它会失败。

**没有服务器级服务商密钥。** 每次文本和图像运行都使用用户添加的密钥。唯一的服务器端 AI 路径是 `AI_MOCK_MODE`（进程内 fake，零密钥演示）和本地 Kokoro TTS。没有凭据的运行会以 422 `credentials_required` 拒绝；预检和批量估算端点会报告调用方是否有可用的文本和图像密钥。内容过滤回退和视觉一致性检查是可选的，并且必须指明用户自己的某个凭据。文本运行可以通过 `ai: {manual: true}` 完全退出服务商：任务编译其提示词，以 `awaiting_input` 停放，并从粘贴回来的答案完成——按同一 schema 校验，不计费。参见 [WITHOUT_API_KEYS](WITHOUT_API_KEYS.md)。一次运行所选服务商的超时和并发来自 `AI_TEXT_TIMEOUT_MS`、`AI_TEXT_MAX_CONCURRENCY`、`AI_IMAGE_TIMEOUT_MS` 和 `AI_IMAGE_MAX_CONCURRENCY`。图像质量默认 `IMAGE_QUALITY=low`，输出尺寸菜单默认为 `IMAGE_SIZES`。

**自带密钥（BYOK）与按运行选择模型。** 用户在 Account → AI providers 中添加服务商密钥（DeepSeek、OpenAI、Anthropic、Google、Meta、OpenRouter、ElevenLabs，或任何公开 HTTPS 的 OpenAI 兼容端点）。密钥通过列出模型来验证，以 AES-256-GCM 加密，绝不返回（仅 `…last4`），从日志中脱敏，并且只有其所有者可以使用——在 worker 中再次检查（`docs/SECURITY.md` 有加密和轮换细节）。每次文本/图像生成和旁白合成接受 `ai: { credentialId, provider?, model? }`；该选择在请求时校验（`apps/api/src/lib/ai.ts`）并存储在任务上（`generation_jobs.parameters.ai`、`audio_jobs.options.ai`），因此重试会保留它。`ProviderResolver`（`packages/services/src/providers.ts`）按任务构建服务商并按凭据+模型缓存实例，因此并发限制器和限流冷却由使用同一密钥的每个任务共享。`credentialId: null` 没有可回退的服务器密钥，在 `AI_MOCK_MODE` 之外会被拒绝。

**由哪个服务商运行任务**由运行所指定的凭据决定：其 `kind` 选择实现，其 base URL 默认来自服务商目录（`packages/domain/src/providers.ts`）。自定义 base URL 必须解析到公开地址，这会阻止内部服务。在 `AI_MOCK_MODE` 中，密钥以未验证状态存储，每次运行都使用 fake。未定价的模型以 $0 记录 token，直到管理员添加费率快照。

| 能力 | 实现（`packages/ai-text`、`packages/ai-image`、`packages/audio`） |
| --- | --- |
| 文本 | DeepSeek 原生；Anthropic Messages（流式）；OpenAI 风格的流式 chat，用于 OpenAI、OpenRouter、Meta、Google（`/v1beta/openai`）和自定义端点 |
| 图像 | OpenAI Images；Gemini `generateContent`；Meta `muse-image-1.0`（`/images/generations`，参考图和编辑通过 `/images/edits` 以 data URL 传递，蒙版作为带指令的额外图片，通过 `image_unit_rate` 按每张图片固定 $0.01）；OpenRouter（带 `modalities: ["image","text"]` 的 chat completions） |
| 语音 | Kokoro（本地，默认）；OpenAI `/audio/speech`（PCM）；Gemini TTS（L16）；ElevenLabs（`pcm_24000`）——全部包装为 24 kHz 单声道 WAV，以便与 Kokoro 拼接 |

**结构化输出。** 文本运行总是经历提取 → 按 Zod schema 校验 → 一次 `json-repair` 调用 → 清楚地失败。`packages/ai-text` 在放弃之前会从散文、代码围栏、尾随逗号和被截断的响应中恢复 JSON。

**Meta 文本。** `MetaMuseTextProvider`（`packages/ai-text/src/meta.ts`）以 `stream: true` 和 `stream_options.include_usage` 调用 Meta Model API（`/chat/completions`，兼容 OpenAI），因为 Meta 可能对长时间非流式请求返回 504；增量被组装进同一个 `TextResult`，因此提取 → 校验 → 修复保持不变。除非调用方设置温度，否则省略（Muse Spark 针对 1.0 调校）。`*-contributor` 模型更便宜，因为 Meta 可能会用提示词和补全进行训练。

**Gemini 图像。** `GeminiImageProvider`（`packages/ai-image/src/gemini.ts`）以 `responseModalities: ["IMAGE"]` 和 `imageConfig {aspectRatio, imageSize}` 调用 `POST {credential base URL}/models/{model}:generateContent`；提示词之后是带标签的内联参考图。Gemini 没有蒙版参数，因此蒙版编辑会先发送全分辨率目标，然后把蒙版作为带指令（“change only transparent areas”）的额外图片发送。宽高比会吸附到 1:1、2:3、3:2、3:4、4:3、4:5、5:4、9:16、16:9、21:9 中最接近的一个；输出通常是约 1K 的 JPEG。用量按模态把 `promptTokensDetails`/`candidatesTokensDetails` 映射为图像和文本 token；成本使用播种的 `google/*` 费率快照，它们按 token 为图像输出定价（一张 1K 图像约 1120 个 token）。安全结束原因（`IMAGE_SAFETY`、`PROHIBITED_CONTENT`、……）和 `promptFeedback.blockReason` 变为不可重试的 `content_policy`；没有图像的响应是可重试的 `invalid_response`。

## 专家

`/app/experts` 保存与专家的对话：内置专家（`BUILTIN_EXPERTS`，`packages/prompts/src/experts.ts`）或用户编写的专家（`experts` 表）。对话保留专家系统提示词自己的副本（`expert_chats`），因此编辑或删除专家绝不会改变已在进行中的对话，并且它可以按对话调整。每个回复由 `expert-chat` v2 构建：一个简短通用框架（用用户的语言回复，用 `project_data.language` 撰写项目材料，把项目数据当作摘要、在判断需要全文时索取全文，并遵循项目的画风）、对话的系统提示词、对话关于某个项目时的项目摘要（`apps/api/src/lib/experts.ts` 中的 `projectSummary`：角色阵容、地点、道具、世界备注、画风和章节摘要），然后是最后 40 条消息及其最近附带的 4 张图片。使用 *Generate image* 时，回复以一行 `IMAGE PROMPT:` 结尾；只绘制那一行（或单独一行标记之后的段落），因此其后写的注释或叠加文字会留在回复中。它按所选宽高比绘制，参考图为：附加到问题的图片，然后是提示词点名的项目角色和地点的已批准参考图，最后是项目的风格参考图（最多 6 张），并附加项目的艺术指导。

回复在请求返回后在 API 进程中运行（`runExpertReply`），因为推理模型可能比代理保持请求打开的时间更长；页面轮询对话状态。文本本身是流式的：流式服务商（Anthropic、OpenAI 风格的服务商，以及调用方要求时的 DeepSeek，通过 `TextRequest.onText`）会在答案到达时转发它；它至多每 100 ms 发布到对话的 Redis 频道，页面从 `GET /api/expert-chats/:id/stream`（服务器发送事件，每用户至多 4 个打开）读取，并每 2 秒保存一次，因此中途打开的页面也能看到它。不流式的服务商在完成时显示整个回复。20 分钟后仍待处理的回复是被重启截断的，会显示为失败以便重试。使用 *Paste it yourself* 时，回复会等待，整个对话准备好复制，粘贴的答案（以及随之上传的任何图片）会完成它。用量记录为 `expert_chat` 和 `expert_image`，记在对话的项目上，或记在无项目上，用户自己的用量页面会包含它。附加到对话中或在其中绘制的图片是属于用户的 `source_image` 资产，在对话有项目时属于该项目；没有项目的图片只有其所有者可读。

### 输出动作

完成的回复提供四个动作（*Use as*：New project、Premise、Outline、YouTube text）。每个都会排队一个 `expert_extract` 文本任务（`POST /api/expert-messages/:id/extract`，带动作和通常的 `ai` 选择），因此它会像任何文本步骤一样使用服务商密钥或在粘贴模式下运行，带校验和一次修复。回复及其所回答的问题在任务排队时被复制到任务上，因此之后重试回复不会改变提取所读取的内容。四个模板共享一个框架：从回复出发，保留其名称和措辞，采用它推荐的选项（或第一个），并用项目的语言撰写。其 schema 在 `packages/schemas` 中（`experts.ts`）：`ProjectConcept`（标题、一句话梗概、前提、项目类型、格式、故事想法）、`ProjectPremise`（梗概和前提）、`StoryOutline`（带标题和摘要的章节）以及现有的 `YoutubePackage`。

任务不会应用任何东西。对话在回复下方显示结果供审核和编辑，`POST /api/expert-extractions/:id/apply`（审核后的 `data`、`again`，以及概念项目的 `attachChat`）用与普通路由相同的代码应用它：以故事想法作为 `idea` 修订创建项目（并可选地把对话移到它上面）、替换描述（梗概、一个空行、前提）或 `settings.youtubePackage`，或添加 `outline` 故事修订（每章一个 `Chapter N: title` 段落）。应用操作记录在任务上（`result.applied`：何时、多少次，以及它创建的项目或修订），因此重新加载后对话会显示“Applied”并带链接。任务在任何东西改变前以一条语句被认领，因此双击或重试不会应用两次；第二次应用会以 409 `already_applied` 拒绝，除非 `again: true`（对话中的 *Apply again*，位于确认之后）。应用失败会把记录恢复原样。前提、大纲和 YouTube 文本需要关于某个项目的对话；任务在该项目中运行（其预算、其 Generation 页面）。来自无项目对话的概念是唯一没有项目的任务：`generation_jobs.project_id` 为 null，只有其所有者可以读取或回答它，其用量记在无项目上（只有服务器的月度上限对它生效），并且从对话本身跟踪它。

## 每个文本步骤获得什么

每个步骤的指令按模板版本固定；变化的是随它们发送的项目数据，在 `apps/worker/src/handlers/text.ts` 中构建。自 0.7 起：

- **章节规划**（`projectPlanningData`）：章节及其节拍；世界备注和艺术指导；每个角色的键、名称、角色、别名、简短外貌、显著特征、性格、举止、服装名称和一个 `protagonist` 标志；来自最新已应用故事分析的角色阵容关系；每个地点的摘要、关键特征和光照；每个道具的摘要；前一章的收尾状态、角色和地点变化以及揭示的事实，以及来自其之前每一章的 `earlierRevealedFacts`。
- **分镜提示词准备**（`pagePrompts`）：场景（带其目的、时间、天气、连续性和状态）和页面（目的、节奏、强调、翻页钩子）；每个分镜的规格，角色以**名称**表示（绝不用数据库 id），其地点（摘要、关键特征）、其道具以及其中所说的对白。
- **旁白**（`narrationText`）：章节、前一章的收尾状态和揭示的事实、世界备注，以及章节的角色阵容（名称、角色、别名、性别呈现，用于名字和代词）；每个分镜的节拍、情绪和对白。
- **分镜图像**（`GenerationPlanner.panelContext`）：连续性是场景的备注和起始状态、章节中较早场景永久改变的内容（`continuityDeltas`）、当此场景未设置时前一场景的结束状态，以及较早分镜的要求，每一项仅当它涉及分镜中的某人（或不涉及任何人）时才保留。
- **故事圣经**（自 `page-planning` v7、`panel-prompts` v5、`narration` v6、`panel-generation` v12 起）：关于每个步骤从中获得什么，见下面的[故事圣经](#story-bible)。

应用故事分析会把其设定、规则、技术、魔法、派系、制服、反复出现的景物、载具、类型、基调、主题、母题和备注写入空的世界备注，并把其摘要写入空的项目描述（封面由此绘制）。

## 故事圣经

项目的正典，在 **Bible** 页面（`/projects/:id/bible`；`GET /api/projects/:projectId/bible`，数据模型见 [DATA_MODEL](DATA_MODEL.md#story-bible-biblets)）：**事实**（kind、subject、文本、可选的包含式章节范围、表示必须成立的规则的 `fixed`、表示可被看到的 `visual`）和**角色状态时间线**（受伤、外貌、服装、物品、地点、地位、知识或其他，从某章某场景编号起；较晚的外貌、服装、地点或地位会替换较早的，其余保持到其结束章节）。

**每个步骤接收什么**（`bibleInEffect`，`packages/domain/src/bible.ts`，通过 `packages/services/src/bible.ts` 中的 `bibleFor`）。范围覆盖该章且 subject 是整个故事（空、“world”）或该步骤所涉及的人或物的事实；在该处对该步骤所涉及角色生效的状态；先处理固定规则；至多 40 条事实和 40 条状态。空的圣经不发送任何东西。

| 步骤 | 落在哪里 | 关于谁和什么 | 在何时 |
| --- | --- | --- | --- |
| 章节规划 | `project_data.bible` | 该章标题、摘要、文本和节拍提到的角色和主体 | 该章：开始时的状态加上期间的变化，标记为“from scene N” |
| 旁白 | `project_data.bible` | 其分镜上的该章角色阵容，以及其文本提到的东西 | 该章，与规划相同 |
| 分镜提示词准备 | `context.bible` | 页面的角色、地点和道具，以及其节拍提到的东西 | 页面的场景 |
| 分镜图像 | `STORY CANON (must hold)` | 分镜的角色、地点和道具 | 分镜的场景；仅视觉事实以及受伤、外貌和物品状态，每种至多 12 条 |

指明角色某套服装的服装状态也会为他们着装：在没有分镜指派或分镜服装文本另有说明时，服装解析（`resolveOutfits`）会使用它，包括参考图（来源 `bible`，先于默认服装）。图像提示词会略去其他服装状态，因为 `WARDROBE` 行已经携带所穿服装。`GET /api/projects/:projectId/bible?chapterId=` 返回 `inEffect`，正好是该章的规划和旁白所接收的内容。

**从故事中提取**（`POST /api/projects/:projectId/bible/extract`，一个章节用 `chapterId`，`ai` 和 `batch` 与任何文本步骤相同，包括粘贴模式）排队一个 `bible_extract` 任务。`bible-extract` v1 读取章节文本（标题为 `=== Chapter N: title ===`）、带别名和服装的角色阵容、地点、道具、世界备注、关系、每章的记忆（状态变化和揭示的事实）以及已有的圣经，并返回 `BibleExtraction`：带章节编号的事实和以名字指名角色的状态。任务不保存任何东西。页面显示建议供勾选；`POST /api/bible-extractions/:id/apply` 保存审核后的列表（或整个建议），按名字或别名匹配角色（任何大小写）、按编号匹配章节，并跳过（并列出）两者都不匹配的条目。它在同一事务中于任务上认领，因此第二次应用会以 409 `already_applied` 拒绝，除非 `again: true`。**Discard** 应用空列表。

## 故事时间线

**Timeline** 页面（`GET /api/projects/:projectId/timeline`）按故事时间顺序而非讲述顺序列出故事的事件：闪回位于它实际发生的位置。每个事件有 `when`（故事对那一刻的称呼）和可选的 `day`，即同一尺度上的故事日编号，页面据此显示自前一个有日期事件以来的时间、标记倒行的日期，并从其 `birth` 事件给出每个角色在事件时的年龄。事件绑定到讲述它的章节（和场景编号），而圣经中从某章某场景起保持的角色状态会显示在其开始的事件处（`packages/domain` 中的 `placeOnTimeline`）。事件可手工添加、编辑、删除和重新排序，或由 **Extract from story**（`POST /api/projects/:projectId/timeline/extract`，一章或全部，包括粘贴模式）排队一个 `timeline_extract` 任务：`timeline-extract` v1 读取章节文本和角色阵容并返回 `TimelineExtraction`。`POST /api/timeline-extractions/:id/apply` 保存审核后的列表：角色按名字或别名，章节按编号，有日期的事件放在第一个日数更晚的现有事件之前；除非 `again: true`，只应用一次。时间线不会发送给规划或旁白。

## 连续性检查

`POST /api/projects/:projectId/continuity-checks`（一个章节用 `chapterId`，否则每个有分镜或旁白的章节；`ai` 和 `batch` 与任何文本步骤相同）在发送前的响应中给出章节数和估算（约 2,500 个 token 加上每个分镜、旁白台词和圣经条目的少量，按所选模型的费率定价）；然后用 `confirm: true` 发送时，它会对照该估算检查预算，并为每章排队一个 `continuity_check` 任务。在 Bible 页面上，这是 *Continuity* 和 *Rule checks* 选项卡；MCP `run_continuity_check`。

`continuity-check` v1 接收作为数据的：该章的场景（状态和变化）、其分镜（引用 `p<page>.<panel>`、节拍、带服装和动作的角色阵容、连续性要求、至多六行对白）、项目语言中的旁白台词（引用 `n<number>`），各自至多 400 条；该章生效的圣经及引用（每条生效的固定规则为 `R<n>`，无论它关于谁；关于该章提到的人和物的事实 `F<n>` 和状态 `S<n>`）；前一章的摘要、收尾状态、变化和揭示的事实、较早揭示的事实，以及下一章的摘要。它返回 `ContinuityReport`：发现（严重程度、消息、位置、引用的台词、它所矛盾的对象及其文本）以及每条 `R<n>` 的通过、警告或失败（省略的计为通过）。它被要求只报告与数据之间的真实矛盾，而不是风格或质量。

处理程序把引用解析到分镜（及其页面）、旁白台词、场景或章节以及圣经事实，替换该章未解决的发现，并跳过任何与已忽略或已解释的项匹配（位置和引文）的发现。队列（`GET /api/projects/:projectId/continuity`，MCP `get_continuity_report`）把每个发现链接到其被修复的位置；`PATCH /api/continuity-findings/:id` 将其标记为 `fixed`、`ignored`（带原因）或再次 `open`，`POST /api/continuity-findings/:id/explain` 保存一条新的圣经事实（来源 `continuity`）并将其标记为 `explained`。同一报告列出每条固定规则及其在该章最近一次已完成检查中的判定，以及其中最差的。规则只对照作品的文本检查：没有任何视觉模型查看画作。

## 色彩模式、格式和音频计时

- **色彩模式优先于预设**：`styleSection()` 会为全彩项目丢弃预设单色的 `colorPolicy` 行，并完全丢弃 `screenTones`，因此一个提示词绝不会同时带有“Black and white with grey tones”和“Full color artwork”（实测：青年向预设曾在彩色项目中渲染为单色）。
- **`projectType` 是方向，不是标签**：每种类型都添加一行格式（漫画的墨线质感、韩漫的精修数字感、条漫的手机可读性、美漫的粗犷勾线、绘本的绘画感）。
- **照片写实风格**：带有 `photoreal: true` 的风格定义（内置 **Realistic** 预设，或从照片描述的样式）会用实拍摄影替换格式行，在每一行开场中称图像为“live-action film”，并要求“photorealistic live-action film still”而不是分镜。在非全彩的项目中，它要求黑白摄影，而不是色彩模式的墨线和网点。
- **音频**：TTS 片段在存储时会被修剪静音（`TTS_TRIM_SILENCE`、`TTS_TRIM_THRESHOLD_DB` −45 dBFS、`TTS_TRIM_KEEP_MS` 25 ms），因此 `pauseAfterMs`（350 ms）和视频呼吸（`packages/domain/src/video.ts` 中的 `VIDEO_BREATH_MS` = 150 ms）是切换处唯一的停顿。未修剪的缓存音频不会被重用。在此之前，每次镜头切换都带有约 1.2 秒的静音（占一部影片的 24.6%）。

## 影片项目与视频

`settings.format` 是 `comic` 或 `film`。影片项目用 `shot-planning` 而不是 `page-planning` 规划：每页一个满幅 16:9 镜头，无气泡，页面几何强制为 `FILM_PAGE`（1920×1080，无页边距或装订线）。两种格式都导出视频——`video_pages`（页面剪辑）和 `video_panels`（分镜剪辑）——`GET /api/video-preview?cut=page|panel` 返回与渲染器相同的镜头列表和旁白，因此 `apps/web/src/features/video/VideoPreview.tsx` 在浏览器中预览剪辑而无需编码任何东西。渲染本身是 worker 中确定性的 ffmpeg 工作：导出列表见 `docs/DEPLOYMENT.md`，帧级规则见 `docs/VIDEO_EXPORT_REFERENCE.md`。

## 提示词质量规则

来自生产输出的规则，全部版本化（旧的文本版本仍注册以便复现）——`story-analysis` v3、`page-planning` v7、`shot-planning` v4、`panel-prompts` v5、`narration` v6 以及图像模板：

- **圣经是可绘制的**：具体描述符、以范围表示的表面年龄、一套带颜色和材质的默认服装；`immutableTraits` 仅是 3–6 个身体可见标记（绝不是能力、知识或情节事实——“cannot read”曾进入每个图像提示词）；中性的身体措辞。
- **分镜是一个凝固的瞬间**：每个角色一个可见动作，没有动作序列或不可见的内心状态；恰好是画面内的可见角色；光照指明来源、方向和色温；场景以广角开场；连续不超过两个相同的镜头类型；可读文字（屏幕、标牌、文件）绝不是主体。
- **旁白流畅**：绝不提到分镜、页面或图片，变化开场，一种时态和视角，开头有钩子、结尾有转折，TTS 友好（无括号或符号）。
- **图像**：满版出血，无绘制的页边距、色带、边框或分镜线（均在生成画作中见过）；屏幕或标牌上没有可读文字；解剖和手部正确；参考图集没有标签或色块且完整在画面内；蒙版编辑在蒙版边缘混合线宽、阴影和光照。

在 DeepSeek 上实时检查过（2026-09-16）：分析 v2 和规划 v5 无需修复即通过校验；不可变特征全部是视觉的，圣经 lint 干净，没有重复的镜头类型，在温暖的艺术指导没有令人不安的光照分镜。

## 内容策略加固

图像审核器（尤其是 Meta Muse）会以概率方式拦截边缘提示词，因此一个无害的场景有时会失败。五个层次，全部对用户可见：

- **措辞 lint**（`packages/domain/src/content-lint.ts`）：在实际进入图像提示词的角色字段（外貌、显著特征、衣橱、服装、不可变特征——不含性格）中检查身体伤害词汇（underweight、gaunt、hollow cheeks、sallow、scar、burn、bruise、wound……）。作为 `contentWarnings` 在角色创建/编辑/详情上返回，并在角色阵容卡片上计数，附带中性建议。仅警告。
- **陈旧参考图**：每张参考图存储 `source_fingerprint`，即图像生成时其版本提示词可见描述的哈希。当草稿描述改变时，其参考图报告 `stale: true`——旧图像仍显示旧外观，并被附加到每个分镜。把分镜迁移到没有新的已批准参考图的版本会返回 409 `no_approved_reference`，除非 `force: true`。
- **艺术指导约束规划**：自 `page-planning` v4 和 `panel-prompts` v2（当前为 v7 和 v5）起，规划器接收 `artDirection`（预设、光照、自定义风格），并且必须让 `lighting` 和 `emotion` 保持在其范围内——温暖喜剧中没有恐怖光照或痛苦情绪，也绝不把孤独人影 + 底光 + 痛苦情绪 + 高机位或倾斜机位放在一起。
- **预检**（`GET /api/projects/:id/preflight?chapterId=`，也随批量生成估算返回）：带有伤害词汇的分镜、痛苦组合，以及陈旧或缺失的参考图——在任何东西被花费之前。它还会同时报告凭据就绪情况。
- **服务商策略 + 回退**：Meta 的图像服务商在发送前会软化明确的伤害词（报告为 `softened`，并记录日志）。当*分镜生成*被 `content_policy` 阻止时，worker 会在项目的回退服务商上**重试一次**（`settings.contentPolicyFallback`，Settings → Content filter fallback：可选，默认关闭，必须指明用户自己的某个凭据，且绝不是刚刚拒绝的服务商/模型），并设置 `panels.review`，使分镜在关闭前显示“needs review”。其他失败绝不切换服务商。

参考图衍生尺寸按服务商而定——见 `docs/IMAGE_REFERENCES.md`。

## 预算上限、批量暂停和队列恢复

- **预算上限**（`settings.budgetUsd`，新项目为 **$5**）：一旦记录的花费达到上限，API 会以 402 `budget_exceeded` 拒绝新的 AI 工作；Web 客户端会询问并用 `x-allow-over-budget: 1` 重试。批量估算包含预算，当其估算会达到上限时，已确认的批量运行会被拒绝，排队中的批量任务在启动时会重新检查它，暂停该批次而不是超支。
- **服务器预算上限**（Admin → Usage，默认 `INSTANCE_BUDGET_USD_MONTHLY`）：整个服务器本日历月（UTC）的花费。在相同位置先于项目上限检查（`assertBudget`、worker 的批量闸门），以 402 `instance_budget_exceeded` 拒绝，任何头都无法覆盖它。批次和制作运行会像在项目上限处一样暂停。
- **暂停/恢复批次**：`POST /api/generations/batches/:batchId/pause|resume`。暂停会从 Redis 移除尚未开始的任务并将其标记为 `paused`（原因在 `failure_reason` 中）；运行中的任务会完成。以 `auth` 或 `quota` 失败的任务会自动暂停其批次的其余部分。恢复会重新武装任务的 outbox 行——相同的任务 id，因此 BullMQ 会去重。
- **生产运行**绝不请求越界：只有项目有上限时运行才能开始，而 `budget_exceeded` 拒绝会暂停运行，直到上限被提高（见[生产运行](#production-runs)）。
- **队列恢复**：worker 会重新发布 Redis 条目已消失的 `queued` 生成、音频和导出任务（启动后 15 秒，然后每 5 分钟），因此 Redis 清空或恢复绝不会使任务滞留。

## 旁白停顿和风格

片段之后会得到 `narrationPauseMs`（默认 350 ms）；每个场景和章节的最后一个片段会得到 `sceneBreakPauseMs`（700 ms）。停顿在合成时应用，因此 `POST /api/chapters/:id/narration/pauses` 会在不触碰音频的情况下重新应用设置。`narrationStyle` 存储在项目设置中，并在旁白请求没有明确风格时使用，因此每一章都以相同的声音撰写。

## 发音词典

`settings.pronunciation` 是一个 `{ term, spoken, caseSensitive (false), wholeWord (true) }` 列表（“Qi” → “chee”）。TTS worker 在其发送给语音的文本中，为每个服务商把每个术语替换为其发音形式（`packages/domain` 中的 `spokenText`，一遍，先早后长的匹配优先）；旁白、字幕和文字排版保留书面文本。一个片段的 `text_sha256` 是该发音文本的哈希，因此音频缓存以所说的内容为键。保存不同的词典会重新哈希项目的片段（`rehashNarrationSegments`）：只有发音文本改变的片段会读作陈旧，*Synthesize missing* 或制作运行的音频步骤只会重新配音那些片段。项目模板像任何其他设置一样携带词典，因此由模板创建的新项目会以它开始。

## 旁白 QA

`POST /api/chapters/:id/narration/lint`（或对每个有旁白的章节用 `/api/projects/:projectId/narration/lint`）一次性对章节的台词、按阅读顺序排列的分镜（视频的镜头）及其对白，以及其当前音频运行 `packages/domain/src/narration-lint.ts` 中的确定性检查：

- 重复的句子开头（相同的头两个词在五句内出现三次），以及平淡的节奏（连续六句或更多长度几乎相同）；
- 某个角色阵容名字在五句内被提及超过三次；
- 几乎重复的台词（词二元组相似度 0.7 或以上）；
- 重述其分镜对白的台词（共享连续五个词，或对白大部分实词）；
- 首句或末句开头或结尾像另一章某章的章节；
- 密度：一个镜头携带超过每分镜目标字数两倍、连续三个或更多镜头没有旁白（跨镜头的台词覆盖它们），以及配音音频的每分钟字数与目标时长偏差超过 25%（默认 150）。

`semantic: true` 还会为计数无法发现的东西每章排队一个 `narration_lint` 任务：用其他话重复的含义（章节内以及与较早章节相比）、第三次解释的事实，以及只描述其画面的台词。提示词把台词命名为 `L1…Ln`，并带上每行台词的画面（来自其分镜规格：节拍、动作、构图、情绪）和对白；较早的章节以摘要和每行台词第一句的形式输入，最近的优先，在 30,000 字符预算内，因此长项目保持在上下文内。

发现按章节、语言和来源（`rule` 或 `ai`）存储在 `narration_findings` 中，带有其 kind、台词和相关章节的指纹。一次运行会替换其来源的发现，并返回它们与上次运行相比如何（`found`、`introduced`、`remaining`、`resolved`）：再次发现的保留其状态（已忽略的保持忽略，已修复的重新打开），不再发现的被移除。`GET /api/projects/:projectId/narration/findings` 列出它们，并按状态、kind 和章节计数；`PATCH /api/narration-findings/:id` 忽略或重新打开一个；`GET /api/projects/:projectId/narration/density` 按章节给出字数、每镜头字数、无声镜头和每分钟字数，以及某一章的逐镜头数据。

**只修复被标记的内容。** 带 finding id 的 `POST /api/chapters/:id/narration/fix` 排队一个 `narration_fix` 任务，它查看每句台词以获取上下文，但只可改写被标记的台词；点名任何其他台词的答案中的该条目会被丢弃。任务结果是 `{ lineId, before, after }` 的列表；此时尚未写入任何东西。`POST /api/chapters/:id/narration/fix/apply` 应用全部或其中一部分（自那以后编辑过的台词会被跳过）、把发现标记为已修复、重新切分台词（未改变的句子保留其音频）、只为已配音台词中改变的片段排队合成、在该章上重新运行确定性检查并返回比较结果，并且用 `recheck: true` 在修复所用的模型上再次排队 AI 检查。无声段落和语速需要添加台词或更换语音，不提供改写。

**音频检查。** 同一路由上的 `audio: true` 还会对该章（或每个已配音章节）的已配音音频排队一个 `audio_check` 任务（无模型，不花钱）。每个当前片段的 WAV 以 10 ms 窗口测量（`analyseWav`，`packages/audio`）：语音电平（高于 -45 dBFS 的窗口的 RMS，因此停顿不会降低它）、峰值、削波（连续三个或更多满刻度样本）以及第一个和最后一个声音之间最长的静音。规则（`audioFindings`，`packages/domain/src/narration-lint.ts`）标记无声录音（语音低于 -50 dBFS）、削波（从 20 ms 起记为 high）、台词内部的停滞（超过 1.5 秒的停顿）以及比其章节中位数响或轻超过 6 dB 的台词。每章的旁白还会连同其停顿写成一个 WAV，并由 ffmpeg 的 EBU R128 表（`ebur128=peak=true`）测量：综合响度、响度范围和真峰值，在任务结果中，并在发现响应中作为 `audio`（每章最新测量）；与其它章节中位数相差超过 3 LU 的章节会被标记（`audio_loudness`），因为把整部影片归一化到 -14 LUFS 会让它偏离。发现以来源 `audio` 存储。它们靠新录音而非改写来修复：带 `lineIds`、`onlyMissing: false` 和 `newTake: true` 的 `POST /api/chapters/:id/narration/synthesize` 会再次合成那些台词，即使相同文本、语音和语速已缓存（本地 Kokoro 每次都给出相同录音，因此在那里编辑台词或更改其语速；云语音通常给出新的）。再次运行检查以看到它们被解决。

## 故事覆盖

`POST /api/projects/:projectId/story/coverage` 针对已应用的故事修订（最新已应用分析所读取的那个；`storyRevisionId` 选择另一个）排队一个 `story_coverage` 任务。worker（`handlers/story-coverage.ts`）把修订切分成带字符偏移的段落（`packages/domain/src/coverage.ts` 中的 `splitParagraphs`：空行，否则换行，超过 2,400 字符的任何内容在句末切开），并把它们分组为至多 12,000 字符的部分。每个部分是一次 `story-coverage` 请求：段落作为 `[P12] …` 放在 `<story_content>` 中，计划作为每章的键（`C3`）、标题和摘要，加上该部分周围章节的场景（`C3.S2`）及其摘要和分镜节拍，在 24,000 字符预算内。一个部分落在何处由每章在文本中的源文摘录找到，或在摘录找不到时按比例确定。答案给每个段落 1–5 的权重，并点名讲述它的场景或章节；缺少段落的答案会被送回修复（或在粘贴时以缺少的键拒绝）。

根据该映射，`coverageFindings` 报告：

- **被遗漏** —— 权重 3 或以上且没有任何东西讲述的段落，连续的会合并为一个跨度；
- **讲述两次** —— 在两个或更多章节中讲述的段落；
- **空间多于或少于其权重** —— 其分镜份额达到故事份额 2.5 倍或低于其 1/2.5 的章节（当它指向另一方向时，还包括其某个场景），故事份额是每个段落的权重 × 长度按讲述它的内容分摊。两者都低于 2% 的份额不予评判。

结果保留每个发现及其源跨度（在修订中的偏移）和章节与场景 id、每章的故事份额、分镜和旁白字数，以及段落映射。`GET /api/projects/:projectId/story/coverage` 返回最新报告，带每个跨度的摘录、自那以后已应用故事或计划（章节、场景、页面、分镜）是否改变，以及任何仍在运行的检查。粘贴模式每个部分问一个问题。

## 导入的旁白

在 OpenManga 之外录制的旁白（另一个 TTS、一位配音演员）可以替换合成。旁白页面上的 *Import recording* 为章节或整个项目发送一个文件（`POST /api/chapters/:id/narration/import` 或 `/api/projects/:projectId/narration/import`，文件作为原始请求体，最大 `IMPORT_MAX_UPLOAD_MB`）并排队一个 `narration_import` 任务（每个项目一次一个，一次尝试；结束时删除上传）：

1. ffmpeg 把录音解码为 24 kHz 单声道，即旁白的格式。
2. 本地 Whisper 服务（`services/whisper`，compose profile `stt`，`WHISPER_URL`）以词级时间戳转写它，以 NDJSON 流式返回。在 8 个 CPU 核心上测量，`large-v3-turbo` int8 以约 0.55 倍实时运行，并几乎逐词完美地转写波斯尼亚语。
3. 词按顺序与片段文本对齐（`alignSegments`，`packages/domain/src/narration-align.ts`）：忽略重音、大小写和标点，两者中都出现一次的三词短语是锚点，锚点之间的词按编辑距离对齐，近似错配以及两个词听成一个（或一个听成两个）计为找到。
4. 至少一半词被找到的每个片段从录音中切出（`pauseMs`，`packages/audio`）：其结尾在其最后一个词之后的第一个停顿（≥150 ms 低于 -50 dBFS 或接近最安静的电平），其开头在其第一个词之前的最后一个停顿，因此两行之间的呼吸或杂散词不属于任何一方。窗口从一个行边缘词的中部延伸到下一行的中部，因为识别器经常把一个词拉伸到旁边的静音上。当讲述者把两行连在一起时没有停顿，切割取词边界 0.1 秒内最安静的 10 ms（`quietestMs`）。录音像合成的录音一样被修剪，并成为该片段的音频。任务运行时被改写的片段保持不动。在一段 25 分钟的波斯尼亚语录音上，14 行书面台词的每个词都被找到，每次切割都落在静音或词边界处。

未找到的片段保留其音频并列在任务结果中。导入的录音（`audio_assets.provider = 'import'`，语音 `imported`）在其文本存在期间为当前：陈旧检测对它忽略语音和语速，而“synthesize missing”会跳过它；显式重新合成会替换它。一个片段的录音也可以直接上传（`POST /api/narration-segments/:id/audio`，转换和修剪，不识别）。

## 旁白语言

旁白台词带有 `language`，因此一章可以在同一画作上为每种语言保存一条音轨。`narration` v3 把目标语言加入 v2 的覆盖和长度规则（日语、中文和泰语的词数按每词 2 个字符估算），v4 保留它们。每个旁白端点、合成、时间线、就绪检查和导出都接受 `language`，默认使用项目语言。

## 一致性检查（视觉 QA，可选）

`settings.consistencyCheck = { enabled, credentialId, model, checks, autoFixBudgetUsd }`。在分镜生成或编辑激活新画作后，一个 `panel_check` 任务把 1024 px 预览加上预期角色阵容（名称、外观，以及分镜对每个角色要求的表情和姿态）发送给具备视觉能力的文本模型（`panel-check` v3，schema `PanelCheck`）。预期外观使用分镜解析出的服装（见 `docs/IMAGE_REFERENCES.md`），而不是圣经的默认衣橱。检查的提示词像每个其他文本步骤一样保存在其任务上。

**视觉检查。** `checks` 把每个维度设为 `off`、`flag`、`regenerate_once` 或 `regenerate_budget`；省略的维度取默认值（人数、身份、服装、杂散文字和被遮挡的面部标记；其余关闭）：

| 维度 | 由谁判定 | 对照 |
| --- | --- | --- |
| `headcount` | 计数 | 缺失的预期角色、意外的人、人数 |
| `identity`、`outfit` | 模型 | 每个角色的图集和分镜解析出的服装 |
| `props`、`location` | 模型 | 分镜的道具和地点（没有时跳过） |
| `expression` | 模型 | 每个角色的表情和分镜的情绪 |
| `pose` | 模型 | **strict** 布局草图的姿态（没有则跳过） |
| `framing` | 模型 | 规划的镜头类型和机位角度 |
| `anatomy` | 模型 | 多余、缺失或扭曲的四肢、手、手指；融化的脸 |
| `text` | 模型 | 画入画作的可读字母或词 |
| `style`、`palette` | 模型 | 项目的画风和色彩模式 |
| `covered_faces` | 测量 | 分镜的气泡和字幕框覆盖人脸框（超过一张脸的 30%） |

只询问开启且有待检查内容的维度，全部在一次调用中；模型在 `aspects` 中把每一项回答为 `{ ok, note }`。判定被确定性地计算并存储在 `panels.qa` 上（`verdict`、`problems`、`failed`、`checks` 和 `autoFix`）；页面网格标出不匹配，Panel 选项卡的徽章命名第一个问题，悬停时显示模型备注，并有一个 **Run check** 按钮（检查过一次后为 **Check again**；`POST /api/panels/:id/check`）。

当失败的维度设为重新生成、项目的检查开启且分镜仍显示被检查的画作时，worker 会用绘制它的密钥排队该分镜的重绘（`operation: "visual-check"`，`parameters.autoFix` = 该行中重绘的序号）；其新画作会依次接受检查。`regenerate_once` 允许连续一次重绘；`regenerate_budget` 在项目自动重绘花费低于 `autoFixBudgetUsd`（默认 $2）时允许至多 3 次。计数跟随画作自己的生成任务，因此手工运行的检查会延续它。否则分镜被标记，`qa.autoFix.skipped` 说明原因。被遮挡的面部仅支持标记：移动文字排版即可修复。项目预算像任何其他生成一样适用于重绘。

**检查所有分镜**（`POST /api/projects/:projectId/checks`，范围为一个页面、一个章节或都不指定表示整个项目）为每个有画作的分镜排队相同的检查，一次至多 500 个。没有 `confirm: true` 时，它只返回计数、跳过什么（无画作、已在检查、已检查）和估算成本。默认（`onlyUnchecked`）跳过其当前画作已有带人脸框检查的分镜。它使用项目的一致性检查密钥（如果设置了），否则使用调用方的文本选择，并且可以作为服务商批量发送。按钮位于章节页面、Storyboard 页面和页面编辑器的文字排版工具上。**Storyboard** 页面（`/projects/:id/storyboard`）显示章节的每个分镜，可筛选为全部、无画作、失败、需审核、检查不匹配或未检查；方向键移动，Enter 在编辑器中打开分镜，C（检查）和 G（重新生成）在花费前询问。

检查还会把每张清晰可见的脸列为一个框（以图像的比例表示），以预期角色或 `unknown` 命名。页面编辑器文字排版工具中的 **Move bubbles off faces**（`POST /api/pages/:id/lettering/fit-faces`，针对一个页面、章节或项目）使用这些框把气泡和字幕移离人脸，并把每个尾巴指向说话者的脸，无需图像调用。没有当前检查（尚无、陈旧或为其他画作所做）的分镜保持原样并计入。DeepSeek 无法读取图像，因此这需要 BYOK 视觉模型。文本服务商在 chat 消息上接受 `images`（OpenAI 风格的内容部分、Anthropic 图像块）。

## 描述参考图

`POST /api/projects/:projectId/images/describe`（multipart：`file`，外加作为表单值的 `aspects`、`custom`、`note`、`ai`、`batch`）上传一张图像并排队一个 `image_describe` 任务；`POST /api/assets/:id/describe` 对项目中已有的图像（分镜、参考图、较早的上传）做同样的事。两者在存储任何东西之前都会拒绝，因此因缺少密钥而被拒绝的请求不会留下孤儿图像。

任务把 1024 px 预览附加到用户消息，并向 `image-describe` v2 请求 schema `ImageDescription`。十一个维度，每个都有自己的提示词片段，而不是一条宽泛的指令：

| 维度 | 返回 | 应用于 |
|---|---|---|
| `style` | `StyleDefinition` | 项目的艺术指导 |
| `character` | `CharacterBible` | 一个新角色 |
| `location` | `LocationDescription` | 一个新地点 |
| `outfit`、`lighting`、`composition`、`mood`、`props`、`era`、`technique` | 散文 + 要点细节 | 手工复制 |
| `pose`（v2） | 一句可直接用于构图的话、逐人物备注、取景 | 审核后作为布局草图的姿态文本（布局草图上的 *Describe pose*） |

映射到实体的三个维度返回**恰好**是该实体现有端点已接受的形状，因此应用结果就是直接 `POST` 该对象——没有翻译步骤，也没有自己的写入路径。每个字段都是可选的：只询问所要求的维度，部分答案仍能解析。模型看不到的内容会放入 `uncertain`，而不是猜测。

提示词禁止识别真实人物或命名图像可能来自的作品；它只描述可见的内容。上传存储为 `source_image` 资产，因此一帧也可以作为参考图附加到后续生成。需要具备视觉能力的密钥——DeepSeek 无法读取图像。

**库是跨项目的，运行则不是。** `GET /api/image-descriptions` 列出过去的描述及其图像、维度、自定义问题和结果，跨越调用方作为成员的所有项目（`?scope=project` 会缩小范围）。一次运行按它发生所在的项目计费并进行访问检查，因为预算和资产在那里——但在别处重用答案不花分文，这正是重点：从一张参考图读出的风格正是你在另一个项目中想要的。`DELETE /api/image-descriptions/:id` 会删除一个及其读取来源的图像，除非同时有分镜或参考图采用了该图像。

应用结果以你所在的项目为目标：风格维度成为新的艺术指导版本，角色和地点维度要么创建新实体，要么向现有实体添加版本。是版本而非编辑，因此无论当前版本的状态如何都能工作，之前的描述留在历史中——并且它不会被设为当前，因为批准才是提升版本的方式（见 [IMAGE_REFERENCES](IMAGE_REFERENCES.md#which-version-a-panel-draws-from)）。

## 带入你自己的画作

`POST /api/panels/:id/artwork/upload`（multipart：`file`）把你已有的图像放进生成本应填充的槽位。PNG、JPEG 或 WebP，由参考图使用的同一上传路径校验并重新编码，因此被截断或标错类型的文件会以 415 拒绝，而不是变成损坏的分镜。

下游无法分辨差异，这是有意为之。上传的图像存储为 `panel_art` 资产，其 `metadata.panelId` 命名该分镜——这是让任何资产成为分镜版本的唯一条件——并把分镜的 `activeArtworkAssetId` 指向它。其 `generationJobId` 只是 null，这就是版本列表左连接任务表的原因：上传的版本与生成的版本一起出现在历史中，可以与它们比较、被取代、放入回收站，或用普通的 `POST /api/panels/:id/versions/:assetId/activate` 恢复。文字排版、页面渲染、条漫拼接、PDF 和视频导出都读取当前画面，从不询问它来自哪里。

上传会立即激活，因为这就是上传的意义。锁定的分镜会拒绝它，正如它拒绝生成一样。

在应用中，它是分镜编辑器 Versions 选项卡中的 **Upload artwork** 按钮，无论分镜是否已有画作都提供——没有版本的分镜正是你没有密钥、而有一张自己图片的情形。

## 服务商批量（半价，最长 24 小时）

批量图像生成（分镜，或每个角色、地点或道具参考图）和文本步骤（故事分析和改写、章节规划、分镜提示词、旁白文本、一致性检查、图像描述、YouTube 包、故事圣经提取、连续性检查）可以按交互价格的一半发送到服务商的批量 API 而不是立即运行：请求上的 `batch: true`，或批量对话框中的 **Send as a provider batch**。仅 OpenAI 和 Google；对任何其他服务商的批量请求会以 400 拒绝（在 `AI_MOCK_MODE` 中它只是正常运行）。批量分镜后排队的一致性检查也会走批量。定价和服务商表见 [COSTS](COSTS.md#provider-batches-half-price-up-to-24h)。

生命周期是两阶段的，因为任何处理程序都不得在 worker 槽位中等待数小时：

1. **提交。** 任务被写入但不入队。一个 `image_batch_submit` / `text_batch_submit` 任务收集它们，按服务商的绑定限制分块（OpenAI：入队输入 token，`OPENAI_BATCH_MAX_ENQUEUED_TOKENS` 留 20% 余量；Gemini：20 MB 内联负载），提交，并把每个任务停在 `submitted`。
2. **轮询和接收。** 一个 `batch-poll` 调度器（`BATCH_POLL_INTERVAL_SECONDS`）读取已完成的批次，并让结果走普通路径：图像照常完成/激活，文本任务带着附加的答案回到自己的队列，以便其处理程序重放并无改动地应用它。

文本批量无需每个处理程序的额外工作：服务商被换成一个在出去时记录请求、在回来时重放批次答案的服务商，因此每个处理程序的校验、应用器和用量记账都像同步运行一样进行。未通过 schema 校验的批量答案会用一次实时调用修复。

花费按半价的 `:batch` 模型记录，因此批量成本单独可见，预算上限看到真实数字。每个分块的幂等键由其中的任务 id 派生，并在服务商自己的元数据中回显，因此在提交和持久化之间崩溃会发现批次已付费，而不是再买一次。

**服务商批量队列满时会等待，而不是失败。** OpenAI 限制一个组织在所有未完成批次中按模型可入队的 token 数（`token_limit_exceeded`，“Enqueued token limit reached”），Google 有等效的入队 token 配额。拒绝可能出现在创建调用上，或对 OpenAI 来说，表现为一个被接受然后未运行即校验失败的批次。无论哪种方式，什么都没运行、什么都没计费，因此（`apps/worker/src/lib/batch-wait.ts`）：

- 已被接受的分块保持已提交。提交器在第一个被拒绝的分块处停止，因为其余的会以同样方式被拒绝。
- 被拒绝的任务保持 `queued`，带 `parameters.queueWait = { since, nextAt, tries, reason }`。`batch-poll` 调度器在 `nextAt` 过后重新提交它们，分别在 5、10 和 20 分钟后，然后每 30 分钟。它会先重新检查项目预算，如同运行器所做。
- 每一轮都会给分块的幂等键添加 `:w<tries>`。一个被接受然后被拒绝的批次仍存在于其旧键下，重用该键会采用拒绝而不是重新提交。
- 等待 24 小时后，任务以 `batch_queue_full` 失败并说明原因。到那时每个较早的批次都已完成或过期，因此是别的东西占着队列。
- 大多数拒绝会事先避免：一个密钥在每个服务商和模型上至多有 `BATCH_MAX_IN_FLIGHT_IMAGE`（4）个图像批次和 `BATCH_MAX_IN_FLIGHT_TEXT`（16）个文本批次在途（在服务商处排队或运行；0 = 无限制）。提交器在构建任何请求之前检查计数，只提交能容纳的分块，并把其余的保留为 `queueWait.held`。被保留的任务也显示为等待，但轮询器在接收后的每一轮都会重试它们，因此已完成批次释放的槽位会在同一轮中填充。它们没有截止时间，并保留其幂等轮次，因为什么都没发送。计数按用户而非按凭据：一个用户对同一服务商的两个密钥共享一个限制。
- 批量横幅和 `GET /api/projects/:projectId/generations/batches` 显示状态 `waiting`（或其他分块在服务商处时的 `submitted`）以及 `queueWaitUntil`：“waiting for room in the provider's batch queue, next try at HH:MM”。暂停和取消与任何排队批次任务一样工作。针对滞留批量任务的维护清扫只让提交任务失败的那些任务失败，因此它不会动这些。

## 目标时长

`settings.targetRuntime = { minutes, wordsPerMinute (150), minShotSeconds (4), maxShotSeconds (8) }`，在 Project settings → Target runtime 中设置，让视频瞄准某个长度。`runtimeBudget`（`packages/domain/src/runtime.ts`）按每章源文本的比例把 `minutes × wordsPerMinute` 的旁白词数分摊到各章，把每份份额按允许镜头时长的中间值换算成镜头，并换算成页面目标（漫画为镜头数 ÷ 3.5，影片和竖屏长条为每个镜头一页，上限 60）。设置目标后：

- 未指定 `targetPages` 请求的章节规划会要求该章的页面目标；
- 未指定 `wordsPerPanel` 请求的旁白文本使用 `wordsPerPanelFor`，即让该章达到其词数份额的每分镜字数，保持在最短和最长镜头所能容纳之间（且在 5–80 之内），而不是 `settings.narrationWordsPerPanel`；
- Exports 页面的视频最小停留从 `minShotSeconds` 开始。
- 故事分析（`story-analysis` v3）会被告知该时长，并要求至少 `chaptersForRuntime` 章：即让每章的份额保持在一次规划容量的 80% 以内所需的章数（影片和长条为 60 个镜头，漫画约 210 个分镜）。一部 3 小时的影片在 6–12 秒镜头下要求 25 章。`GET /api/projects/:projectId/runtime` 把该数字报告为 `neededChapters`，并标记其份额需要多于一次规划的章节（`capped`）；设置页面对两者都会警告。

`GET /api/projects/:projectId/runtime` 返回每章的预算（字数、镜头、页面）与目前规划和已撰写的内容并列，以及当前旁白在该节奏下累计的分钟数。

## 制作预设、模板和策略

新项目可以从制作预设（`packages/domain/src/presets.ts`，由 `GET /api/production-presets` 列出）或用户保存的模板之一开始：`POST /api/projects` 上的 `preset` 是预设键或 `template:<id>`，其设置会合并到新项目的设置中（向导从中填入类型、格式、风格和色彩模式）。预设包括 30 分钟、1 小时、2 小时和 3 小时的 *YouTube recap*（影片、低质量、目标时长、仅主要参考图、文本立即执行、图像走批量、长视频使用更长镜头）、*Manga chapters*、*Webtoon episodes*（中等质量、所有参考图、不批量）和 *Economy draft*。**Save as template**（`POST /api/projects/:projectId/template`）把项目的类型、格式、色彩模式、语言、风格和设置存储在用户的设置中（`projectTemplates`，至多 50 个；缩略图、YouTube 文本和页面尺寸被排除）；故事、角色阵容和文件绝不复制。模板在 Account 中列出和删除（`DELETE /api/auth/templates/:id`）。

**频道配置**高一个层级：模板是某种项目，配置是谁发布它。配置（顶栏中的 Profiles；`GET/POST /api/channel-profiles`、`PATCH`/`DELETE /api/channel-profiles/:id`）命名一个 `preset`（预设键或 `template:<id>`），并携带 `PROFILE_SETTING_KEYS`（`packages/schemas/src/editor.ts`）中的设置：图像质量、参考图和批量策略、目标时长、旁白语音和语速、发音词典（整体替换；应用它会重新哈希它所改变的旁白片段，因此只有它们的音频变为陈旧）、文字排版（视频卡片使用的字体）、`video`（场景切换淡出、logo 水印、片头和片尾卡、`output` 宽高比和分辨率）、`thumbnailStyle`（标题所在侧）和 `youtubeRules`。配置省略的键保持预设或项目的原值。`POST /api/projects` 上的 `profileId`（向导的 *Channel profile*，MCP `create_project`）在未给出 `preset` 时使用配置的预设，然后在其上复制其设置，并记录 `settings.channelProfile` `{id, name, appliedAt}`。没有任何东西保持链接：概览上的 **Re-apply profile** 调用 `POST /api/projects/:projectId/apply-profile`，它列出变更（`from` → `to`，`video` 按部分）并仅在 `confirm: true` 时复制它们；格式、类型和风格绝不改变。Project settings 中的 **Save as channel profile**（`POST /api/projects/:projectId/channel-profile`）从项目创建配置。配置存在于所有者的 `users.settings.channelProfiles` 中（至多 50 个），因此另一个用户的配置 id 只是找不到。

Logo：资产属于项目，因此配置的 logo 是账号资产（`project_id` 为 null，由用户拥有，`metadata.role = "profile_logo"`，用 `POST /api/channel-profiles/logo` 上传），只提供给其所有者，如同专家对话的图片。应用配置会把它作为项目的新资产复制到项目中，因此视频渲染器的“水印是本项目的图片”规则成立，且两者都可以独立删除；重新应用会按哈希比较 logo，未改变时不复制任何东西。从项目保存配置会以同样方式复制项目的 logo，删除配置（或替换其 logo）会移除账号副本。

没有 `video.height` 或 `video.aspect` 的视频导出使用项目的 `settings.video.output`（否则 1080 和 16:9；Shorts 保持 9:16），没有 `side` 的缩略图使用 `settings.thumbnailStyle.side`。

Project settings → Production 下的两个设置：

- `referencePolicy` —— `all`（默认）或 `main`：批量参考图运行跳过次要角色，以及出现在少于两个分镜中的地点和道具。见 [IMAGE_REFERENCES](IMAGE_REFERENCES.md)。
- `batchPolicy` —— 生产运行如何花费：`interactive`（默认，一切立即执行）、`images`（文本立即执行，批量图像作为服务商批量）、`hybrid`（文本步骤作为服务商批量，图像立即执行）或 `cheapest`（文本和批量图像都作为服务商批量；缩略图立即绘制）。只有当某步骤密钥的服务商具备批量 API（`BATCH_CAPABLE_PROVIDERS`：OpenAI、Google）且文本选择不是粘贴模式时，该步骤才会走批量，因此 DeepSeek 文本密钥在任何策略下都会立即运行，而不是被拒绝。它只适用于生产运行；手工启动的运行仍会自己选择 `batch`。

## 生产运行

`POST /api/projects/:projectId/production-runs`（项目概览上的 **Production run** 卡片）把整条流水线作为步骤列表运行，存储在 `production_runs` 中（迁移 `0020`），每一步调用与人相同的 API 路由，以启动它的用户身份（`apps/api/src/lib/production.ts`）：

分析 → 审核 → 应用 → 参考图（角色、地点、道具）→ 审核 → 变更的章节 → 规划每一章 → 准备分镜提示词 → 生成缺失的画作 → 变更的旁白 → 撰写旁白 → 合成旁白 → 视频缩略图 → YouTube 包文案 → 审核 → 渲染视频 → 导出 YouTube 包。

**成本计划。** `POST /api/projects/:projectId/production-runs/estimate`（请求体与启动运行相同；MCP `estimate_production_run`；在 *Produce* 和 *Update production* 对话框中随选项和模型变化显示）在任何东西花费之前说明该运行仍会做什么和花费多少（`apps/api/src/lib/cost-plan.ts`）。它遵循运行自己的“只做缺失内容”规则：按章，如果没有页面则规划，为仍有待绘分镜且没有已准备提示词的页面准备提示词，为没有画面的分镜生成画面（对于更新，还包括其规格在绘制之后保存的画作：即 art 步骤会重绘的同一 `staleArt`），如果没有台词则撰写旁白，以及旁白音频（运行使用本地语音配音，因此是时间和磁盘，不花钱）；按项目，分析直到有章节、缺失的参考图（由批量路由自己的 `confirm: false` 估算计数）、缩略图和 YouTube 文本。每个单元按所选模型的费率定价（批量减半，`batchModel`），并采用该服务器过去 90 天来自 `ai_usage` 的该类型每任务平均用量，或在内置的 `DEFAULT_UNIT_USAGE` 直到有任何用量（`fromHistory` 列出从历史定价的类型）。尚未规划的章节会被估算（`estimated`），依据目标时长的每章镜头数或此服务器上已规划章节的平均大小，分析前的角色阵容也一样。计划汇总当前运行的内容和在半价服务商批量中等待的内容、新画作（根据近期画作及其衍生图测量）和旁白（24 kHz WAV）将占用的磁盘，以及剩余的预算，当总额超过上限（运行会在那里暂停）或某个模型没有已知价格时给出警告。粘贴模式的文本模型免费。不排队任何东西。

- **重用。** 每一步只做缺失的内容：一旦项目有章节就跳过分析，参考图和画作只在缺失处绘制，只规划未规划的章节，只为没有台词的章节撰写旁白，缩略图和 YouTube 文本存在时跳过。
- **变更的章节。** 每章记录其规划所依据内容的指纹（其文本，即规划器所读取的）及其旁白所依据内容的指纹（其分镜、节拍和对白）。有页面但文本自那以后改变的章节，或有旁白但分镜自那以后改变的章节是过期的（*What is out of date* 的规划和旁白阶段会计入它），但运行**绝不自行重做它**：重新规划会替换页面和画作。*changed chapters* 审核（规划前）和 *changed narration* 审核（撰写旁白前）会带着列表等待，对于每章，人选择 **Keep current**（`POST /api/chapters/:id/keep`，记录当前指纹）或 **Re-plan** / **Write again**（带 `replace: true` 的普通章节规划或旁白路由；确认会说明它替换多少页面、分镜、已绘分镜或台词）。运行会等待这些任务后再继续；未决定的章节保留它们已有的内容。无论 `reviewGates` 如何，两个审核在没有任何变化时都会跳过。Story 页面在应用修订后的故事后列出相同的章节并提供相同的选择。
- **选项。** `reviewGates`（默认开启）在分析后、参考图后以及渲染前把运行暂停为 `waiting`，直到 **Continue**（`POST /api/production-runs/:id/continue`）。关闭审核门时，每个没有已批准参考图的主体的最新草稿参考图会自动批准。`preparePrompts` 和 `render` 默认开启；`youtube` 对影片项目默认开启。`ai.text` 和 `ai.image` 是该运行的服务商选择。
- **预算。** 运行在每一步不经询问地花钱，因此除非项目有预算上限否则会被拒绝，而 `budget_exceeded` 拒绝会暂停它；提高上限并继续会在同一步恢复。
- **批量**遵循 `settings.batchPolicy`；步骤像任何其他任务一样等待其批次。以粘贴模式作为文本选择时，文本步骤以同样方式等待其答案（见 [WITHOUT_API_KEYS](WITHOUT_API_KEYS.md#production-runs)）。
- **失败。** 分析失败，或某步骤的所有任务都失败，会使运行失败；其他地方的部分失败会在该步骤上注明，运行继续。Continue 会重试失败的步骤，重用它已制作的任何东西。失败的渲染或 YouTube 包导出会以同样方式注明（视频未渲染时跳过包）。
- **音频会得到验证。** 只有当没有旁白任务排队或运行**且**没有片段缺乏当前音频时，合成步骤才算完成（该音频阶段的定义：无音频，或为其他文本、语音或语速的音频）。它从未排队的片段（被拒绝或受限的章节请求）会通过 `POST /api/chapters/:id/narration/synthesize` 带 `segmentIds` 再排队一次；合成失败的片段不会循环重试，而是在该步骤上注明并列在运行的警告中。
- **YouTube 文本和缩略图标题。** *What is out of date* 还会标记（作为 `publishing`，而非阶段）在撰写后项目标题或章节列表改变的 YouTube 文本，或在导出 YouTube 包后再次渲染了整个项目视频的（其章节时间戳来自视频），以及在设置后项目标题改变的缩略图标题。它们所依据的内容由撰写器、缩略图任务和标题编辑记录在 `settings.publishingSources` 中。更新绝不重新生成它们：它以备注“YouTube text may be out of date”/“thumbnail headline may be out of date”结束，运行卡片提供 **Regenerate**（YouTube 包路由，或把标题设为当前标题）和 **Keep current**（`POST /api/projects/:projectId/keep-current`）。
- **带警告完成（最终输出闸门）。** 在报告成功之前，运行会检查输出：每个分镜都有画面，每个有分镜的章节都已旁白，每个片段都有当前音频（音频阶段的定义），当运行渲染整个项目的视频时，视频存在且不短于其旁白（有声片段端到端）超过渲染自身的漂移容差（`videoDriftToleranceMs`），并且没有已知损坏的东西：它排队的、无人重试的失败任务，失败的导出，标记为需审核的分镜，其画作未通过视觉检查的分镜。发现任何东西都会以 `completed_with_warnings` 而不是 `completed` 结束运行，并带 `warnings` 摘要。运行卡片显示“Finished with N unresolved items”，每个都链接到其被修复的位置（Generation、storyboard 的 *No artwork* 或 *Needs review* 筛选、Narration、Exports），并提供 **Retry failed**（对每个列出的任务执行通常的 `POST /api/generations/:id/retry`）、**Review**，以及视频失败时的 **Render anyway**。已完成的运行不能继续。
- **停止**（`POST /api/production-runs/:id/cancel`）结束运行，并默认通过通常的取消路径取消它排队的、尚未开始的内容：其排队的生成任务、在服务商批量中等待、在预算处暂停或等待粘贴答案的任务；音频步骤开始的批次中仍在排队的旁白音频（该步骤上的 `audioBatchIds`）；以及尚未完成的导出。已在服务商处运行的任务会完成，已停止的运行不会对它们返回的任何东西采取行动。`{ "jobs": false }` 只停止运行。活动运行的 `pendingJobs` 说明停止会取消多少任务；卡片的 Stop 对话框会显示它。

**项目健康**（`GET /api/projects/:projectId/health`，**Health** 页面和概览的 Health 卡片，MCP `get_project_health`）把它全部放进一个报告：一个判定（*ready to publish*，或 *N blocking issues*）和条目，每个都有严重程度和指向其被修复位置的链接。阻塞：导出就绪（没有画面的分镜、没有旁白或旁白残缺的章节、没有音频的片段、被取代的版本）、缺失或过期的整个项目视频、未通过视觉检查的分镜。值得知道：每个陈旧阶段和变更的章节、YouTube 文本和缩略图标题、仍在运行的任务和未重试的失败任务、重复相同镜头的连续分镜、未关闭的评论线程。它还显示预算花费与磁盘使用。

**镜头多样性**（`GET /api/projects/:projectId/shot-variety`，MCP `get_project_checks check=shot_variety`，storyboard 的 *Repeated shot* 筛选）：`repeatedShots`（`packages/domain/src/shot-variety.ts`）按阅读顺序遍历章节的分镜，报告同一镜头尺寸持续四个或更多分镜的连续段，或同一尺寸和角度（无角度读作平视）持续三个或更多的连续段，作为*framing* 连续段。它只读取计划，因此不花分文，并且可以在绘制任何画作之前运行；在页面编辑器中或用 `PATCH /api/panels/:id` 更改被标记分镜的镜头类型或机位角度。由新的空白页面组成的章节全是中景平视镜头，因此在被规划之前会显示出来。

API 进程每 10 秒推进运行中的运行；一个项目至多有一个活动运行。一轮推进在运行行上持有租约（`lease_owner`、`lease_until`），因此两个 API 进程绝不会同时推进同一次运行，而已过期的租约（其持有者已死亡）会被接管。
