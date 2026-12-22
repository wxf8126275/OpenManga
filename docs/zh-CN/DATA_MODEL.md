> 中文译本，对应英文原文 [docs/DATA_MODEL.md](../DATA_MODEL.md)。翻译可能滞后于英文原文。

# 数据模型

通过 Drizzle 使用 PostgreSQL。`packages/db/src/schema` 下的九个 schema 文件中共有 80 张表（`auth.ts`、`projects.ts`、`bible.ts`、`media.ts`、`jobs.ts`、`comments.ts`、`experts.ts`、`mcp.ts`、`youtube.ts`，共享的列辅助函数和所有 `pgEnum` 位于 `common.ts`）。UUID 主键（少数 MCP 表改用 token 哈希或 client id 作为键），处处使用 `timestamptz`，迁移位于 `packages/db/drizzle`（`0000_init.sql` … `0038_youtube_stats.sql`）。浏览器安全的行类型从 `@openmanga/db/types` 重新导出。

枚举（`common.ts`）：`approval_status`（`draft|approved|locked|superseded`）、`user_role`（`user|admin`）、`user_status`（`active|disabled`）、`project_type`（`manga|manhwa|webtoon|comic|illustrated_story`）、`reading_direction`（`ltr|rtl|vertical`）、`color_mode`（`full_color|grayscale|bw_manga`）、`project_status`（`active|archived`）、`member_role`（`owner|editor|viewer`）、`asset_type`（`character_reference`、`location_reference`、`prop_reference`、`style_reference`、`panel_art`、`panel_mask`、`cover`、`thumbnail`、`prompt_reference`、`source_image`、`export`、`audio`、`panel_clip`）、`asset_visibility`（`private|public`）、`panel_status`（`planned|prompt-ready|queued|generating|ready|failed`）、`job_status`（`queued|submitted|awaiting_input|processing|completed|failed|cancel_requested|cancelled|paused`；`submitted` 表示正在服务商的批量 API 中等待，`awaiting_input` 表示粘贴模式的任务正在等待答案——两者都不占用 worker 槽位）。

## 账号（`auth.ts`）

- `users` — 用户名和邮箱（转为小写，各自有唯一索引）、显示名、角色、状态，以及 `settings`（JSON `UserSettings`：用于初始化新项目的按账号偏好，以及 `projectTemplates`——最多 50 个已保存的项目设置 `{id, name, projectType, format, colorMode, language, readingDirection, stylePresetKey, customStyle, settings, createdAt}`，绝不包含故事、角色阵容或文件；以及 `channelProfiles`——最多 50 个频道配置 `{id, name, description, preset, settings, createdAt, updatedAt}`，其 `settings` 是 `ProjectSettings` 的 `PROFILE_SETTING_KEYS` 子集，其 logo（`settings.video.watermark.assetId`）是归属该用户、不带项目的资产）。由某个配置创建的项目会在 `projects.settings.channelProfile` 中记录它；参见 [AI_PIPELINE](AI_PIPELINE.md#production-presets-templates-and-policies)。
- `auth_identities` — `(provider, provider_subject)` 唯一；目前只写入 `local` 行（`docs/AUTH.md`）。
- `password_credentials` — Argon2id 哈希，每个用户一行。`sessions` — 不透明 token 的 HMAC-SHA256（唯一）、到期时间、最后使用时间、IP、用户代理、是否吊销。
- `password_reset_tokens` — 带到期时间和 `used_at` 的哈希一次性 token。`dev_emails` — 模拟的外发邮件。
- `provider_credentials` — 用户自己的服务商 API 密钥：`kind`、`label`、可选的 `base_url`、`encrypted_key`（AES-256-GCM，见 `docs/SECURITY.md`）、`key_hint`（最后四个字符——唯一会被返回的部分）、`last_used_at`。
- `audit_events` — 操作者、动作、目标、元数据、可选的项目。
- `activity_stats` — 本地使用统计，按 `(user, day, kind, source, key)` 记录每日总计：`kind` 为 `page`（在某个界面上的活跃时间，`key` 是 Web 路由模板，例如 `/projects/$projectId/pages/$pageId`）或 `action`（一次写请求，`key` 是其方法和 API 路由模式，例如 `PATCH /api/pages/:id/document`），`source` 为 `web`、`agent`（MCP）或 `run`（生产运行），并带有 `count`、`errors` 和 `ms`。不含 id、文本或地址；参见 [SECURITY](SECURITY.md#usage-stats)。

## 项目与故事（`projects.ts`）

- `projects` — 所有者、类型、语言、阅读方向、色彩模式、`status`（`active|archived`）、通过 `deleted_at` 软删除（回收站）、当前风格、封面和缩略图（仪表盘卡片）资产，以及由 `ProjectSettings`（`packages/schemas/src/editor.ts`）校验的 `settings` JSON。`project_members` 携带角色（`owner|editor|viewer`；所有者同样有一行）。
- `project_invites` — 所有者的邀请（迁移 `0024_project_invites`）：项目、角色（`editor|viewer`）、被邀请的 `user_id` 和/或小写 `email`、`token_hash`（邮件中一次性链接的 HMAC，唯一；仅邮件邀请）、邀请人、`expires_at`（7 天）以及 `accepted_at`、`declined_at`、`revoked_at` 三者之一。待处理 = 三者均未设置且未过期（`docs/AUTH.md`）。
- 若干重要开关位于 `settings` 中，而不是作为列存在：

  | 字段 | 含义 |
  | --- | --- |
  | `filmFrame` | 影片项目：`16:9`（默认）或 `9:16`，每个镜头按此形状规划（`planningTemplates`）、绘制（`panel-generation` 为手机合成竖幅画面）和渲染。与 `format` 一样，一旦存在页面便固定不变。 |
  | `format` | `comic`、`film` 或 `vertical`。影片项目每页是一个满幅镜头；创建这类项目时还会应用 `FILM_PAGE`（1920×1080，无页边距或装订线），或者对 `filmFrame: "9:16"` 应用 `FILM_VERTICAL_PAGE`（1080×1920）以及 9:16 的视频输出。竖屏项目是一条滚动长条，从 `VERTICAL_PAGE`（800×1200，无页边距或装订线）开始。 |
  | `storage` | `{enabled, maxAgeDays, kindAges, capGb}` — 项目自己的存储策略和上限，仅所有者可改（`docs/STORAGE.md`）。 |
  | `budgetUsd` | AI 花费的硬性美元上限。新项目创建时为 **$5**，在创建时写入而非作为 schema 默认值，以便旧项目保持无上限。`null` = 无上限。 |
  | `pageWidth/Height`、`pageGutter`、`pageMargin`、`webtoon*` | 合成器使用的页面和条漫几何参数。 |
  | `imageQuality`、`referenceMaxWidth/Height` | 按项目覆盖图像质量和参考图衍生尺寸。 |
  | `narrationVoice`、`narrationSpeed`、`narrationWordsPerPanel`、`narrationPauseMs`（350）、`sceneBreakPauseMs`（700）、`narrationStyle` | 旁白默认值。 |
  | `lettering`、`worldNotes`、`author` | 文字排版默认值和项目元数据。 |
  | `thumbnail` | `{assetId, title, subtitle, side}` — 不带文字的 16:9 视频缩略图画面；标题作为文本保存，在渲染时合成。 |
  | `contentPolicyFallback` | `{enabled, credentialId, provider, model}` — 可选，内容策略拦截时改用用户另一个自有密钥重试一次。 |
  | `consistencyCheck` | `{enabled, credentialId, model}` — 可选，对生成的分镜进行视觉 QA。 |
  | `targetRuntime` | `{minutes, wordsPerMinute (150), minShotSeconds (4), maxShotSeconds (8)}` 或 null — 目标视频长度。按源文本长度分摊到各章（`runtimeBudget`，`packages/domain/src/runtime.ts`），为章节规划提供默认页数目标，为旁白提供每分镜字数。 |
  | `referencePolicy` | `all`（默认）或 `main` — `main` 让批量生成参考图的运行跳过次要角色以及出现在少于两个分镜中的场景或道具。 |
  | `batchPolicy` | `interactive`（默认）、`images`（文本立即执行，图像走服务商批量）、`hybrid`（文本走批量，图像立即执行）或 `cheapest`（两者都走服务商批量）——生产运行如何花费；只有其服务商具备批量 API 的密钥才会走批量。 |
  | `youtubePackage` | `{titles, description, tags, pinnedComment, thumbnailHeadlines}` — 视频的发布文案，由 `youtube_package` 任务写入，之后可自由编辑。 |
  | `repurpose` | `{items: [{id, kind, label, panelIds, lengthSeconds?, aspect?, text, title, caption}]}` — 再利用计划：Shorts、预告片、先导片（`short`/`trailer`/`teaser`，渲染为 `video_shorts`）、`carousel` 和 `quote` 图片，每一项都有其社交标题和说明文字（由 `social_copy` 任务或手工写入）。模板不携带此项。 |
  | `publishingSources` | `{youtubeText, youtubeTextAt, thumbnailTitle}` — 由应用写入：YouTube 文案所依据的标题和章节的指纹，以及缩略图标题是为哪个项目标题设置的；陈旧检测会对比它们（`docs/AI_PIPELINE.md`）。 |
  | `video` | `{fadeAtSceneBreaks, watermark, intro, outro, chapterCards}` — 视频导出设置：在场景切换处淡出到黑（每个镜头可覆盖）、logo 水印 `{assetId, corner, opacity, size}`（项目的图片）、片头/片尾卡 `{title, subtitle, durationMs}` 以及章节片头卡 `[{chapterId, title, subtitle, durationMs}]`，还有钩子变体 `hooks` `[{id, label, text, panelIds, title, thumbnailHeadline}]`（导出通过 `video.hookId` 选取的备选开场）。 |

- `production_runs` — 项目的整条流水线的一次运行（迁移 `0020_production_runs`）：项目、它代表行事的 `user_id`、`status`（`running|waiting|paused|completed|completed_with_warnings|failed|cancelled`；`waiting` 是审核步骤，`paused` 是预算上限或被禁用的账号）、`steps`（JSON，按顺序：`key`，状态 `pending|running|review|done|skipped|failed`，备注，所等待的生成 `jobIds`、旁白 `audioBatchIds` 或 `exportJobId`，后续步骤需要的 `ref`）、`options`（`reviewGates`、`preparePrompts`、`render`、`youtube` 以及该运行的 `ai` 选择）、给人看的 `reason` 和 `warnings`（JSON，迁移 `0028_production_run_warnings`；在它以 `completed_with_warnings` 结束时设置：`failedJobs`（最多 500 个，带 `failedJobCount`）、`panelsWithoutArt`、`segmentsWithoutAudio`、`panelsNeedingReview`、`failedExports`、`chaptersWithoutNarration`、`failedChecks`，以及 `video`，即渲染出的视频有什么问题），还有 `lease_owner` / `lease_until`（迁移 `0030_production_run_lease`）：当前推进它的那一轮，因此两个 API 进程绝不会同时推进同一次运行。由 API 推进（`docs/ARCHITECTURE.md`）。
- `share_links` — 不公开列出、只读的读者链接：项目、可选的章节（null = 整个项目）、随机 `token`（唯一）、创建者、`revoked_at`。无需会话即可在 `/api/public/shares/:token` 下访问（`docs/SECURITY.md`）。
- `panel_comments` — 分镜上的评论线程（迁移 `0025_panel_comments`）：项目、分镜（级联，因此重新规划章节页面时会连同评论一起移除）、`thread_id`（线程第一条评论为 null，否则为该评论的 id）、作者、纯文本 `body`、`mentions`（写入时解析的成员 id）、第一条评论上的 `resolved_at` / `resolved_by_user_id`、`edited_at`，以及在有回复的情况下删除的首条评论的 `deleted_at`（其正文被清空；其他被删除的评论直接移除）。`via_agent` 和 `via_service_id`（迁移 `0034_comment_agent_source`）表示评论是通过某个代理连接写入的以及是哪一个（`user_services`，连接被删除时置 null，而 `via_agent` 保持为 true）；`resolved_via_agent` 和 `resolved_via_service_id` 对解决操作做同样的事。迁移 `0035_better_comments` 在线程第一条评论上增加 `anchor`（`{x, y}`：分镜画面上的一个点，以宽高的比例表示）、`timecode_ms`（章节视频预览中的一个时刻）、`assignee_user_id`，以及 `artwork_asset_id` / `resolved_artwork_asset_id`（线程开始和解决时分镜的当前画面：修复前与修复后；无外键，画面之后可能被删除）；还为通过读者链接留下的评论增加 `guest_name` / `share_id`（无作者）。
- `share_links.allow_comments`（同样在 `0035` 中）— 打开链接的人可以用一个名字发表评论。
- `notifications` — 某个用户的通知：用户、项目、`kind`（`mention|reply|assigned|guest`：被提及、你的线程中有回复、有线程指派给你、访客通过读者链接发表评论）、评论、操作者（访客则为空）、`read_at`。
- `story_revisions` — 一旦设置 `locked_at` 便不可变（分析会引用它们）；编辑已锁定的修订会分叉出新的修订。按 `(project, revision_number)` 唯一。
- `story_analyses` — 某个修订经过校验的 `StoryAnalysis` JSON；`pending → completed → applied`（或 `failed`）。

- `series`（`0037_series`）— 属于其所有者的一系列作品：标题、描述、`library_project_id`（承载其共享角色阵容、世界、风格和故事圣经的项目）以及 `channel_profile_id`。`projects.series_id`、`series_role`（`episode` | `library`）和 `episode_number` 将项目放入其中；`characters`、`locations` 和 `props` 带有 `source_id`（它们所跟随的库条目）和 `synced_version_id`，`project_styles` 和 `bible_facts` 带有 `source_id`。`visibility`（`off` | `unlisted` | `public`）和 `public_slug`（唯一）开启其读者页面（`0048_public_series`）。参见 `docs/SERIES.md`。

## 结构（`projects.ts`、`media.ts`）

- `chapters` — 顺序、标题、摘要、源文摘录，以及**章节记忆**：开场/收尾状态、角色和场景状态变化、揭示的事实、节拍、`last_plan`（`ChapterPlan`）和 `plan_status`，还有 `plan_fingerprint` / `narration_fingerprint`（迁移 `0033_chapter_source_fingerprints`，会为已规划或已旁白的章节回填）：规划与旁白所依据内容的 md5，陈旧检测会将其与当前值对比（`docs/ARCHITECTURE.md`）。`publish_at`（`0048_public_series`）：从何时起章节出现在其系列的读者页面上；未来时间会将其列为即将推出，null 则使其不出现。
- `scenes`（地点、时间、天气、角色、目的/开场/推进/高潮/收尾、连续性备注、初始/最终状态、连续性增量）和 `story_beats`（在场景内有序）。
- `pages` — 顺序、目的、节奏、视觉重点、翻页钩子、布局模板键（内置模板，或已保存布局的 `custom:<id>`：用户的保存在 `users.settings.layouts`，项目的副本在 `settings.layouts`）、`edge`（此页在项目装饰边之上的装饰边，`0039_page_edge`）、像素宽/高、可选的阅读方向覆盖、审批状态。
- `panels` — 归一化的 `frame`（以页面比例表示的框；可选 `points`，相对于该框的 3–24 点多边形轮廓，用于异形分镜：画面被裁剪成该形状且边框跟随它，而裁剪、气泡和视频镜头仍使用该框；可选 `edge`，分镜自己的边框样式，覆盖项目的 `settings.edges.panels`）、`image_transform`（焦点 + 缩放，页面上显示的裁剪）、`shot_type` 和 `camera_angle`（自由文本）、`story_beat`、`alt_text`（`0051_panel_alt_text`：分镜对屏幕阅读器展示的内容，手工写入；null：由其节拍、对白和音效生成）、`effects`（JSON，最多 6 个漫画特效，在每次渲染中绘制在画面上，迁移 `0044_panel_effects`）、`source_span`（JSON `{start, end, text}`，分镜所讲述的章节文本部分，在规划时无需 AI 追踪；其 `text` 已不在章节中的分镜说明它被修订过）、`location_version_id`、`character_version_ids`、`prop_version_ids`、`active_artwork_asset_id`、`status`、审批状态，以及四个提示词和 QA 字段：`prompt_override`（文本，用户编辑过的提示词）、`prompt_draft`（JSON，`page_prompts` 任务写入的各段）、`qa`（JSON，当前画面最近一次一致性检查：判定、问题、所询问和未通过的视觉检查、各维度的判定、角色阵容和人数、用于把气泡移离人脸的人脸框，以及 `autoFix`——它排队的重绘或未重绘的原因；当更新的画面替换了被检查的画面时标记为 `stale`）和 `review`（JSON `{reason, message, at}`，当画面需要人工查看时设置——例如因为它来自内容策略回退服务商）。`planned_lettering`（JSON `{dialogue, sfx}`）在自动文字排版关闭时保存章节规划的对白（说话者解析为角色）和音效，直到 Editor → Lettering → *Letter from plan* 放置它们并清除。`seam`（JSON）是竖屏长条分镜与前一格的衔接方式。`video`（JSON `ShotVideo`，迁移 `0021_video_shots`：`motion`、`fade`、`disabled`、`holdMs`；null = 默认值）是作为视频镜头的分镜（`docs/VIDEO_EXPORT_REFERENCE.md`）。`guide`（JSON `{assetId, strength}`，迁移 `0026_panel_guide`）是随其生成发送的布局草图（`docs/IMAGE_REFERENCES.md`）。
- `experts`（用户自己的专家）、`expert_chats`（一次对话、它自己的系统提示词副本、可选的项目）和 `expert_messages`（角色、文本、状态 `done|pending|awaiting_input|failed`、附件和生成的图片资产 id、诸如 `generateImage` 的选项以及回复的 `imagePrompt`）；参见 `docs/AI_PIPELINE.md`。
- `panel_specs` — 带版本的 `PanelSpec` 文档，按 `(panel, version_number)` 唯一，由 AI 或用户编写。用户的规格可以添加 `direction`（执导控制：机位高度、镜头感、景深、镜头目的、对焦主体，以及每个角色的展示侧面、朝向、视线、纵深和手持物）；它不属于规划器的答案格式。
- `dialogue_lines`（向量 `Bubble`）、`sound_effects`（`SfxStyle`）、`narration_lines`（按 `language`，因此一章可以在同一画面上承载多条旁白音轨；可选的页内框；`video` JSON `{untilPanelId, startOffsetMs, endOffsetMs}` 将台词拉伸到多个视频镜头）→ `narration_segments`（TTS 单元：文本、`text_sha256`（朗读文本的哈希：应用项目发音词典后的文本）、语音/语速覆盖、`pause_after_ms`、当前音频资产）。
- `lettering_translations` — 对白气泡或页内字幕在另一种语言中的文本，用于同一画面的翻译版（迁移 `0046_lettering_translations`）：项目、`source_type`（`dialogue|caption`）、`source_id`、`language`、`text`、`source_sha256`（翻译时原文的哈希：原文变化会使其显示为陈旧）、`edited`（手工编辑，机器翻译不会改动它）。
- `narration_findings` — 按章节音轨保存的旁白 QA 发现：`source`（`rule`、`ai` 或 `audio`）、`kind`、`severity`、`line_ids`、`related_chapter_ids`、`message`、`status`（`open|ignored|fixed`）以及按 `(chapter, language, source)` 唯一的 `fingerprint`，重跑时据此让已忽略的发现保持忽略。

## 角色阵容与世界（`projects.ts`）

- `characters`、`locations` 和 `props` 带有 `deleted_at`（回收站）。删除其中一个时也会以相同时间戳删除其参考图，因此恢复它会恰好带回那些图片。
- `characters` → `character_versions`（圣经 JSON、`immutable_traits`、状态、父版本、变更备注）+ `character_aliases` + `character_outfits`。`outfit_assignments`（在 `media.ts` 中）为分镜设置服装，`onward`（按阅读顺序直到下一次变更）或仅用于该 `panel`；参见 `docs/IMAGE_REFERENCES.md`。
- `locations` → `location_versions`，`props` → `prop_versions` — 同样的版本化结构。
- `location_states` — 一个地点在故事时间中的状态（迁移 `0042_location_states`）：项目、地点（级联）、`name`、`description`（与设计不同之处）、`keywords`（与场景的时间和天气匹配）、`from_chapter_id` / `until_chapter_id`（含端点，null = 开放）。场景通过 `scenes.location_state_id` 手工选择；状态自己的参考图是带 `location_state_id` 的 `reference_assets` 行。
- `style_presets`（内置和自定义）和 `project_styles`（版本化的项目风格）。
- `asset_features` — 图片的近似重复特征，每个资产计算一次（迁移 `0045_asset_features`）：64 位差分哈希、其中部 16x16 的边缘图和外环的颜色直方图。
- `asset_marks` — 资产库如何归档资产（迁移 `0049_asset_marks`）：`tags` 和 `collections`（字符串数组）和 `favourite`，按资产（级联）；项目被复制时随文件一起复制。`licence` `{text, url}`（`0050_asset_licence`）：文件来自何处以及按什么条款，用于来源记录。
- `board_items` — 项目的参考板（迁移 `0043_board_items`）：项目、`asset_id`（级联）、`note`、`order`、作者。把某一项用作参考图时，会把该图片的副本存为该参考自己的资产；作为布局草图时，分镜指向参考板图片本身。
- `reference_assets` — 将一个标准资产精确关联到一个主体版本（角色、地点、道具或风格），带有 `kind`（`portrait`、`full_body`、`multi_angle`、`expression_sheet`、`outfit`、`location`、`location_panorama`、`location_sheet`、`prop`、`prop_multi_angle`、`style`、`uploaded`）、可选的服装、可选的地点状态、审批状态、`is_primary`，以及 `source_fingerprint`——参考图生成时主体版本提示词可见描述的哈希，陈旧检测据此进行（`docs/AI_PIPELINE.md`）。

## 故事圣经（`bible.ts`）

迁移 `0029_story_bible`。章节引用按章节 id，并按章节的当前顺序读取，因此范围会随其章节移动；删除章节会让该范围在那一侧保持开放。`source` 为 `user`、`extracted`（从审核过的 `bible_extract` 任务保存）或 `continuity`。

- `bible_facts` — 项目、`kind`（`character|relationship|power|organisation|place|object|term|rule`）、`subject`（以名字表示的人或物；整个故事则为空）、`text`、`fixed`（必须成立的规则）、`visual`（可被看到，因此会进入图像提示词）、`from_chapter_id` 和 `until_chapter_id`（含端点；null = 开放）、`source`、作者。
- `character_states` — 角色状态时间线的一条记录：项目、角色（级联）、`kind`（`injury|look|outfit|item|location|rank|knowledge|other`）、`text`、`chapter_id`（null = 从开头起）、`scene_number`（在该章内从 1 开始；null = 其开头）、`until_chapter_id`、`outfit_id`（角色服装之一，用于服装状态）、`source`、作者。较晚的外貌、服装、地点或地位会替换较早的；其他种类保持到 `until_chapter_id`。
- `timeline_events` — 故事时间线（迁移 `0041_timeline_events`）：项目、`order`（故事时间顺序，而非讲述顺序：闪回位于它实际发生的位置）、`kind`（`event|birth`）、`title`、`description`、`when`（故事自己对那一刻的称呼）、`day`（同一尺度上的故事日编号，用于计算流逝时间和——配合角色的 `birth` 事件——年龄）、`chapter_id` 和 `scene_number`（在哪里讲述；圣经状态通过它们找到其故事时间）、`character_ids`、`source`（`user` 或从审核过的 `timeline_extract` 任务 `extracted`）、作者。
- `continuity_findings` — `continuity_check` 任务发现的矛盾（迁移 `0031_continuity_findings`）：项目、章节（级联）、任务、`severity`（`high|medium|low`）、`message`、`quote`（有问题的台词或节拍）、`evidence`（它所矛盾的内容）、`place`（JSON `{ref, panelId, pageId, narrationLineId, sceneNumber}`：在哪里修复）、`fact_id`（它违反的圣经事实）、`status`（`open|fixed|ignored|explained`）、`resolution`（忽略的原因，或解释性事实的文本）、解决者和时间。对章节的新检查会替换其未解决的发现，并跳过再次发现的、之前已忽略或解释过的项（地点和引文相同）。每条固定规则的判定保存在任务结果中（`rules: [{factId, verdict, note}]`）。

## 资产（`media.ts`）

- `assets` — 所有文件的一个抽象：所有者、项目、`type`、可见性、不透明 `storage_key`（唯一）、MIME、尺寸和时长、字节大小、**SHA-256**、审批状态、`parent_asset_id`（编辑血缘）、`generation_job_id`、元数据、软删除（`deleted_at`；被删除的资产只在回收站视图中提供，见 `docs/STORAGE.md`）。专家对话中的图片没有项目，仅属于其所有者。
- `asset_variants` — 可丢弃的衍生文件（`thumbnail`、`preview`、`prompt_ref`、`web`、`export`），带有唯一的确定性 `cache_key`、生成它们的参数，以及用于保留策略的 `last_used_at`。
- `audio_assets` — 缓存的 TTS 输出，按 `(project, text_sha256, voice, speed)` 键控，带有语言、服务商/模型版本、采样率和时长。

## 任务、用量、导出（`jobs.ts`）

- `prompt_overrides` — 项目对内置提示词的自有规则（提示词实验室，迁移 `0047_prompt_overrides`）：项目、`template_name`、`version`、`rules`、`note`、`active`（每个模板至多一条；没有则为内置）、作者。文本模板保留其头部、数据规则和答案格式；分镜图像则追加规则。任务在 `parameters.promptOverrides` 中记录所使用的版本。
- `generation_jobs` — `kind`（`story_analysis`、`story_rewrite`、`chapter_plan`、`page_prompts`、`narration_text`、`character_reference`、`location_reference`、`prop_reference`、`style_reference`、`panel_generation`、`panel_edit`、`panel_check`、`cover`、`coverage_sheet`、`duplicate_scan`、`thumbnail`、`youtube_package`、`image_describe`、`narration_lint`、`narration_fix`、`audio_check`、`narration_import`、`story_coverage`、`image_batch_submit`、`text_batch_submit`、`expert_extract`、`bible_extract`、`timeline_extract`、`lettering_translate`、`continuity_check`、`narration_retime`、`social_copy`）、其项目（仅当来自无项目对话的 `expert_extract` 时才为 null，且只有其所有者可读）、队列、优先级、状态、批次、目标类型/id、尝试次数和 `max_attempts`、失败代码/原因、服务商/模型、服务商请求 id、模板名/版本、编译后的提示词、提示词/参考/选项哈希、参数（包括该运行的 `ai` 选择）、输入、结果、计时、`cancel_requested_at`，以及 `retried_by_job_id`——重试创建替代任务时设置，以便轮询器能把已处理的失败区分开。
- `generation_inputs` — 实际发送的资产和变体 id，带有 `role`（`target`、`mask`、`character_ref`、`location_ref`、`prop_ref`、`style_ref`、`layout_guide`、`previous_panel`）、顺序、标签、发送尺寸和衍生元数据。`generation_outputs` — 产出的资产，带 `activated` 标志。
- `prompt_templates` / `prompt_versions` — 启动时从代码同步，正文加 SHA-256（`docs/PROMPT_SYSTEM.md`）。
- `audio_jobs` — 一次 TTS 请求：片段目标、选项（包括其 `ai` 选择）、状态、尝试次数、结果音频资产以及 `reused_cache` 标志。
- `export_jobs` 和 `exports` — `kind` 为 `png_pages`、`jpg_pages`、`pdf`、`cbz`、`epub`、`webtoon`、`zip_package`、`project_json`、`narration_audio`、`timeline`、`agent_package`、**`video_pages`**、**`video_panels`**、**`video_shorts`**、`youtube_package`（该范围内最新的已完成视频及其字幕、章节时间戳、缩略图和发布文案，打包为 zip）、`carousel` 和 `quote_image`（再利用的静帧，见 `docs/VIDEO_EXPORT_REFERENCE.md`）、`print_cover` 和 `print_preflight`（封面在 `result.cover` 中的尺寸和问题，预检报告在 `result.preflight`；见 `docs/PRINT.md`）、`psd_pages` 和 `layered_package`（用于后期加工的图层文件，见 `docs/DEPLOYMENT.md`），以及 `project_import`（导入复用导出任务机制，并在 `result` 中报告 `{projectId, warnings}`；视频渲染在那里保留其 `series`、其缓存分段的 `sectionKeys` 和 `sections: {reused, encoded}`）。选项（例如 PDF 的 `pageSize`，包括 `kdp_*` 裁切尺寸）是任务上的 JSON。`exports` 保存产出的文件资产、其名称和 `expires_at`（生成后 30 天）。删除导出会立即移除其任务行和文件。
- `ai_usage` — 服务商、模型、操作、请求 id、token 计数（文本输入/输出、图像输入/输出、缓存）、可计费的 `images`、`characters` 和 `video_seconds`、原始用量 JSON、所用费率快照、估算成本、延迟、是否成功、元数据。
- `provider_rate_snapshots` — 可按模型编辑、带生效日期的费率：文本输入/输出和缓存输入、图像输入/输出以 USD/百万 token 计，另有 `image_unit_rate`（按生成图片计、以美元表示，用于按图片统一计费的服务商）、`character_rate`（按百万字符计、以美元表示，用于语音服务商）和 `video_second_rate`（按视频秒数计、以美元表示，键为 `<model>@<resolution>[+audio]`）。
- `provider_batches` — 向服务商异步批量 API 的一次提交，覆盖一次批量运行的多个任务：能力（`image|text`）、服务商、模型、服务商句柄、唯一幂等键、状态（`pending|running|succeeded|partial|failed|expired|cancelled`）、请求/完成/失败计数、待清理的上传文件 id，以及提交/轮询/接收时间。
- `outbox` — 事务性队列发布：队列、任务名、任务 id（每个队列唯一）、负载、优先级、状态 `pending|published`、尝试次数、最后错误。
- `error_events` — 为管理视图捕获的服务端错误。
- `instance_settings` — 管理员在运行时更改的服务器级设置，每个 `key` 一个 jsonb `value`，并记录更改者和时间。`budget` 保存 `{ monthlyUsd }`，即每月 AI 花费上限（null 表示无上限）。没有行则应用环境变量默认值。

## 代理访问（`mcp.ts`）

MCP 服务器存储的内容（见 [MCP](MCP.md)）。token 和代码只以 HMAC 形式保存。

- `user_services` — 一个已连接的代理：其用户、类型（`oauth` | `pat` | `app`，即应用内代理）、名称、OAuth client id、scope、项目访问权限（`all` | `selected`）、`allow_project_create`、审批模式（`ALLOW_ALL` | `REQUIRE_APPROVAL`）、最后使用时间、吊销。
- `user_service_projects` — `selected` 连接可触及的项目。
- `personal_access_tokens` — `om_pat_…` 的 HMAC、最后四个字符、到期时间、最后使用时间、吊销。
- `oauth_clients` — 动态注册的客户端（`oc_…`）以及获取的 Client ID Metadata Documents（id 即文档 URL）：名称和精确的重定向 URI。
- `oauth_authorization_requests` — 到达时冻结的授权请求（客户端、重定向、state、PKCE challenge、resource、scope）；同意时按 id 引用它并只完成一次。
- `oauth_authorization_codes`、`oauth_access_tokens`、`oauth_refresh_tokens` — 一次性代码；访问和刷新 token 绑定到客户端、连接、资源和 scope；刷新 token 按族分组以支持轮换和重用检测。
- `mcp_approval_requests` — 被暂存的调用：工具、action key、敏感度、摘要、存储的参数及其哈希、幂等键、目标快照、估算、状态（`pending|approved|denied|expired|stale|executed|failed|execution_unknown`）、结果或错误。每个相同调用至多一个 `pending` 请求；在运行中途被中断的 `approved` 请求会变为 `execution_unknown`，且绝不重跑。
- `mcp_approval_rules` — 记住的决策，按 `(connection, project, action key)` 唯一。
- `agent_runs`（`0036_agent_runs`）— 一次应用内代理运行：其用户、项目和连接、目标、状态（`planning` → `awaiting_plan` → `running` ⇄ `waiting_approval` → `completed` | `stopped` | `failed` | `cancelled`）、它启动时的预算和项目花费、文本模型（`run`）、计划及用户对计划的反馈、步骤（想法、工具、参数、状态、被截短的结果）、思考任务以及它所等待的审批。
- `mcp_idempotency` — 调用方按 `(connection, tool, key)` 的幂等键，在调用运行前认领：状态（`running|pending_approval|completed`）、参数哈希、要重放的结果。
- `audit_events.service_id` — 被审计动作所经由的连接（浏览器则为 null）。

## YouTube 统计（`youtube.ts`）

[YouTube 统计](DEPLOYMENT.md#youtube-stats)存储的内容。其他一切（每日 Analytics 历史、实时计数器）在页面请求时从 Google 读取，仅保存在短暂的 Redis 缓存中。保留策略见 [SECURITY](SECURITY.md#youtube-data)。

- `youtube_channels` — 一个已连接的频道：其所有者、YouTube 频道 id、标题、上传播放列表、OAuth 刷新和访问 token（AES-GCM，与服务商密钥同一 key ring）、授予的 scope、为它创建的 Reporting API 任务（`reporting`：`basic` / `combined` 任务 id、从各自读取的最新报告、最后查找报告的时间）、最后的 reporting 错误、`status`（`active|revoked`）以及 `verified_at`（Google 最后一次确认授权的时间）。按 `(user, channel)` 唯一。
- `youtube_links` — 链接到项目的已发布视频：视频 id、频道 id 和标题、`kind`（`film|short`）、标题、缩略图、发布时间、时长、它来自的导出文件（`export_id`）或再利用计划 Short（`short_id`）、标签、链接者，以及当它位于链接用户所连接频道上时的 `connection_id`。按 `(project, video)` 唯一。
- `youtube_snapshots` — 视频在某一时刻的公开计数器（观看、喜欢、评论），由链接它的每个项目共享。使用所属频道 token 读取时带有 `connection_id` + `authorized`（随频道删除）；否则保留 30 天。
- `youtube_reach` — 来自 Reporting API reach 报告的缩略图展示次数，按 `(connection, video, day, source)`：`source` 为 `''` 是带有点击率的总计行（`channel_reach_basic_a1`），任何其他值是流量来源代码（`channel_reach_combined_a1`，仅展示次数）。只保留在该连接下链接的视频的行。

## 索引

按所有者和更新时间索引项目；章节、场景、页面、分镜和节拍的排序；生成任务按状态、项目、目标和批次；资产按项目和类型；唯一 `storage_key` 和变体 `cache_key`；用量按创建时间和项目；唯一会话 token 哈希；唯一 `(provider, provider_subject)`；旁白台词按 `(chapter, language, order)`；音频缓存按 `(project, text hash, voice, speed)`；outbox 按 `(status, created_at)` 和唯一 `(queue, job_id)`；唯一分享链接 token；生产运行按 `(project, created_at)` 和按状态；唯一服务商批量幂等键；每个 `*_versions` 表按 `(subject, version_number)` 唯一。

大表上的外键也被索引（Postgres 不会自己这么做）：否则删除资产、片段、页面或分镜时会扫描每一行可能指向它的记录。通过这些字段的查找也同样索引：按生成任务或资产查用量、资产和分镜画面；按项目查页面、旁白台词和片段以及故事节拍；按页面和分镜查旁白台词；按片段和资产查音频；按场景查分镜。

## 交换格式

`ProjectInterchange`（`packages/schemas/src/interchange.ts`，`schemaVersion: 1`）是稳定的导出和导入格式：引用和按 id 的资产清单，绝不包含原始数据库行。故事圣经随 `bible` 传递（事实和状态，章节、角色和服装以引用表示）；在此格式之前写出的包导入时没有任何圣经内容。它支撑 `zip_package`、`project_json` 和 `project_import` 三种类型。

## 生产恢复（`snapshots.ts`，迁移 `0055`）

- `chapter_snapshots` 存储版本化的章节生产文档、其页面/分镜计数、原因、创建者和操作 `group_id`。一个组可以跨多个章节，并通过普通路由原子地恢复。
- `snapshot_assets` 将每个快照链接到它所需画面、草图、片段和音频。移除快照会释放这些链接；保留策略排除被链接的文件，硬删除在移除文件前会检查链接。
- `generation_jobs.estimated_cost_usd` 和 `audio_jobs.estimated_cost_usd` 在任务排队、运行或提交期间预留估算值。已记录的用量会减少剩余预留；最终和暂停状态会释放它。
