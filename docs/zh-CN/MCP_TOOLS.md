# MCP 工具与 scope 目录

<!-- 由 `bun scripts/mcp-docs.ts` 从 apps/api/src/mcp 生成，请勿手改。 -->

连接方式、审批、手动模式与错误模型见 [MCP](MCP.md)。英文原文见 [../MCP_TOOLS.md](../MCP_TOOLS.md)。

每次成功的结果都是 `{ ok: true, status, data?, approval?, requestId, links? }`：`status` 为 `completed`（此时 `data` 是下面描述的结构）或 `pending_approval`（此时 `approval` 说明等待用户批准的内容）。错误是 `isError: true` 的工具结果，形如 `{ ok: false, error: { code, message, status, details?, requestId } }`。

## 服务器说明

OpenManga 把故事制作成漫画、条漫和旁白视频。你以已登录用户的身份行动，权限限于该连接被授予的 scope 和项目。

自上而下、小步推进：项目 → 故事 → 章节 → 场景 → 页面 → 分镜。一个项目可能有 20 多章、1000 多个分镜；一次只读改一章或一页，列表要分页。

异步工作：启动 AI 工作的工具会立即返回任务。用 get_job 轮询（不要密集轮询，间隔几秒）。queued/processing 表示等待；awaiting_input 表示手动（粘贴模式）任务在等你的答案；completed/failed/cancelled 为最终状态。

手动（粘贴）模式不需要服务商密钥：给文本工具传 ai: { manual: true }。任务进入 awaiting_input 时，调用 get_manual_prompt，按它展示的 schema 写出答案（get_answer_schema 解释每个 schema），再用 submit_manual_answer 提交。章节规划会依次提多个问题（先是 ChapterOutline，然后每个场景一个 ScenePages）：重复直到任务完成。答案被拒绝时任务保持 awaiting_input 并给出 lastError；只修它指出的地方再提交。

花费：图像生成、服务商文本、视觉和云语音使用用户自己的服务商密钥和预算。批量工作先用 estimate_bulk_generation 估算再 run_bulk_generation。绝不绕过 budget_exceeded、instance_budget_exceeded 或 credentials_required；告诉用户。

审批：有些调用不直接执行，而是返回 status "pending_approval"。这不是错误。告诉用户有审批在等待并给出 approvalUrl。不要再次调用原工具。稍后用 get_approval_request 检查（不要循环）；executed 时从其结果继续；denied 时尊重；expired 时仅在仍需要时重新提议；stale 时先重新读取目标。

错误带 code：scope_missing 和 project_not_granted 表示此连接未获该访问权限（请用户在 OpenManga → 代理访问中修改）；approval_denied_by_rule 表示用户在此处总是拒绝该操作；conflict 通常意味着版本已批准/锁定或任务状态不对（创建新的草稿版本，而不要编辑锁定版本）。

## Scopes

| Scope | 授权说明 | 工具 |
| --- | --- | --- |
| `projects:read` | View projects and project metadata. | `list_projects`, `get_project`, `list_channel_profiles`, `duplicate_project`, `search_project`, `get_project_checks`, `project_storage`, `prompt_lab`, `list_series`, `get_series`, `get_image`, `manage_assets`, `asset_library`, `estimate_production_run`, `get_staleness`, `get_project_health` |
| `projects:write` | Change project settings, state and metadata, and trash or delete stored assets. | `update_project`, `set_project_status`, `delete_project`, `manage_series`, `manage_assets`, `write_social_copy`, `keep_publishing_text`, `use_expert_reply` |
| `projects:create` | Create new projects. | `create_project`, `duplicate_project`, `use_expert_reply` |
| `story:read` | Read story revisions and analyses. | `get_story`, `get_story_revision`, `get_story_analysis`, `get_story_coverage`, `run_story_coverage`, `get_story_bible`, `get_timeline`, `run_continuity_check`, `get_continuity_report` |
| `story:write` | Create and edit story revisions and apply story analyses. | `save_story_revision`, `run_story_analysis`, `edit_story_analysis`, `apply_story_analysis`, `run_story_rewrite`, `write_ad_script`, `manage_story_bible`, `run_bible_extraction`, `apply_bible_extraction`, `manage_timeline`, `run_timeline_extraction`, `apply_timeline_extraction`, `use_expert_reply` |
| `library:read` | Read characters, locations, props, styles and references. | `list_library`, `get_library_item`, `manage_character_details`, `project_style`, `get_image` |
| `library:write` | Create and edit characters, world entities, versions, outfits, styles and references. | `apply_story_analysis`, `create_library_item`, `update_library_item`, `manage_library_version`, `manage_character_details`, `migrate_character_panels`, `manage_references`, `project_style`, `manage_location_states`, `manage_reference_board` |
| `chapters:read` | Read chapters, scenes, beats and pages. | `list_chapters`, `translate_lettering`, `get_chapter_source`, `get_chapter`, `get_page`, `manage_layouts`, `get_accessibility` |
| `chapters:write` | Create, edit and re-plan chapters, scenes and pages. | `apply_story_analysis`, `manage_chapter`, `run_chapter_plan`, `manage_scene`, `manage_page`, `keep_stale_chapter` |
| `panels:read` | Read panel specs, prompts and artwork metadata. | `list_chapter_panels`, `get_page`, `get_panel`, `manage_panel_outfits`, `get_panel_prompt`, `find_duplicates`, `compare_models`, `video_clips`, `manage_panel_artwork`, `list_comments`, `get_image` |
| `panels:write` | Create, edit and reorder panels, specs, outfits and lettering. | `migrate_character_panels`, `manage_page`, `manage_lettering`, `update_panel`, `manage_panel_outfits`, `prepare_page_prompts`, `panel_image_tools`, `manage_panel_artwork`, `run_panel_check`, `manage_panel`, `post_comment`, `resolve_comment`, `assign_comment`, `apply_timing_fix` |
| `generations:read` | Read AI job, batch, prompt and generation status. | `list_jobs`, `get_job`, `get_manual_prompt`, `estimate_bulk_generation`, `manage_batch`, `get_production_run` |
| `generations:run` | Start, retry, answer or control AI and image generation work (may spend your provider credits). | `run_story_analysis`, `run_story_rewrite`, `write_ad_script`, `run_story_coverage`, `run_bible_extraction`, `run_timeline_extraction`, `run_continuity_check`, `manage_references`, `run_chapter_plan`, `prepare_page_prompts`, `generate_panel`, `coverage_sheet`, `run_panel_check`, `submit_manual_answer`, `control_job`, `run_bulk_generation`, `manage_batch`, `generate_cover`, `run_narration_generation`, `run_narration_lint`, `propose_narration_fix`, `retime_narration`, `edit_video`, `write_social_copy`, `estimate_production_run`, `start_production_run`, `update_production`, `continue_production_run`, `cancel_production_run` |
| `narration:read` | Read narration text, segments, audio status and timelines. | `get_chapter_narration`, `get_narration_status`, `get_narration_qa`, `get_timing` |
| `narration:write` | Edit narration, request synthesis and delete narration audio. | `edit_narration`, `run_narration_generation`, `synthesize_narration`, `run_narration_lint`, `update_narration_finding`, `propose_narration_fix`, `apply_narration_fix`, `delete_narration_audio`, `apply_timing_fix`, `retime_narration` |
| `exports:read` | Read export status and files. | `export_targets`, `get_provenance`, `suggest_shorts`, `suggest_repurpose`, `list_exports` |
| `exports:create` | Queue and delete project exports. | `create_export`, `delete_exports` |
| `experts:use` | Read and use your expert chats. | `list_experts`, `manage_expert_chat`, `send_expert_message`, `answer_expert_reply`, `retry_expert_reply`, `use_expert_reply` |
| `usage:read` | Read usage and cost information. | `get_project_usage` |
| `stats:read` | Read the YouTube stats of videos linked to your projects. | `get_youtube_stats` |

`get_server_info`、`get_answer_schema`、`describe_api` 和 `get_approval_request`（仅本连接自己的请求）不需要 scope。

## 工具

| 工具 | 敏感级别 | Scopes |
| --- | --- | --- |
| [`get_server_info`](#get_server_info) | read | — |
| [`get_answer_schema`](#get_answer_schema) | read | — |
| [`describe_api`](#describe_api) | read | — |
| [`get_approval_request`](#get_approval_request) | read | — |
| [`list_projects`](#list_projects) | read | `projects:read` |
| [`get_project`](#get_project) | read | `projects:read` |
| [`list_channel_profiles`](#list_channel_profiles) | read | `projects:read` |
| [`create_project`](#create_project) | write | `projects:create` |
| [`update_project`](#update_project) | sensitive-write | `projects:write` |
| [`set_project_status`](#set_project_status) | delete | `projects:write` |
| [`delete_project`](#delete_project) | delete | `projects:write` |
| [`duplicate_project`](#duplicate_project) | sensitive-write | `projects:read` `projects:create` |
| [`search_project`](#search_project) | read | `projects:read` |
| [`get_project_checks`](#get_project_checks) | read | `projects:read` |
| [`get_project_usage`](#get_project_usage) | read | `usage:read` |
| [`get_youtube_stats`](#get_youtube_stats) | read | `stats:read` |
| [`project_storage`](#project_storage) | delete | `projects:read` |
| [`prompt_lab`](#prompt_lab) | sensitive-write | `projects:read` |
| [`list_series`](#list_series) | read | `projects:read` |
| [`get_series`](#get_series) | read | `projects:read` |
| [`manage_series`](#manage_series) | sensitive-write | `projects:write` |
| [`get_story`](#get_story) | read | `story:read` |
| [`get_story_revision`](#get_story_revision) | read | `story:read` |
| [`save_story_revision`](#save_story_revision) | write | `story:write` |
| [`run_story_analysis`](#run_story_analysis) | spend | `story:write` `generations:run` |
| [`get_story_analysis`](#get_story_analysis) | read | `story:read` |
| [`edit_story_analysis`](#edit_story_analysis) | write | `story:write` |
| [`apply_story_analysis`](#apply_story_analysis) | sensitive-write | `story:write` `library:write` `chapters:write` |
| [`run_story_rewrite`](#run_story_rewrite) | spend | `story:write` `generations:run` |
| [`write_ad_script`](#write_ad_script) | spend | `story:write` `generations:run` |
| [`get_story_coverage`](#get_story_coverage) | read | `story:read` |
| [`run_story_coverage`](#run_story_coverage) | spend | `story:read` `generations:run` |
| [`get_story_bible`](#get_story_bible) | read | `story:read` |
| [`manage_story_bible`](#manage_story_bible) | delete | `story:write` |
| [`run_bible_extraction`](#run_bible_extraction) | spend | `story:write` `generations:run` |
| [`apply_bible_extraction`](#apply_bible_extraction) | write | `story:write` |
| [`get_timeline`](#get_timeline) | read | `story:read` |
| [`manage_timeline`](#manage_timeline) | delete | `story:write` |
| [`run_timeline_extraction`](#run_timeline_extraction) | spend | `story:write` `generations:run` |
| [`apply_timeline_extraction`](#apply_timeline_extraction) | write | `story:write` |
| [`run_continuity_check`](#run_continuity_check) | spend | `story:read` `generations:run` |
| [`get_continuity_report`](#get_continuity_report) | read | `story:read` |
| [`list_library`](#list_library) | read | `library:read` |
| [`get_library_item`](#get_library_item) | read | `library:read` |
| [`create_library_item`](#create_library_item) | write | `library:write` |
| [`update_library_item`](#update_library_item) | delete | `library:write` |
| [`manage_library_version`](#manage_library_version) | delete | `library:write` |
| [`manage_character_details`](#manage_character_details) | delete | `library:read` `library:write` |
| [`migrate_character_panels`](#migrate_character_panels) | sensitive-write | `library:write` `panels:write` |
| [`manage_references`](#manage_references) | spend | `library:write` `generations:run` |
| [`project_style`](#project_style) | sensitive-write | `library:read` `library:write` |
| [`manage_location_states`](#manage_location_states) | delete | `library:write` |
| [`manage_reference_board`](#manage_reference_board) | write | `library:write` |
| [`list_chapters`](#list_chapters) | read | `chapters:read` |
| [`translate_lettering`](#translate_lettering) | spend | `chapters:read` |
| [`get_chapter_source`](#get_chapter_source) | read | `chapters:read` |
| [`get_chapter`](#get_chapter) | read | `chapters:read` |
| [`manage_chapter`](#manage_chapter) | delete | `chapters:write` |
| [`run_chapter_plan`](#run_chapter_plan) | spend | `chapters:write` `generations:run` |
| [`manage_scene`](#manage_scene) | delete | `chapters:write` |
| [`list_chapter_panels`](#list_chapter_panels) | read | `panels:read` |
| [`get_page`](#get_page) | read | `chapters:read` `panels:read` |
| [`manage_page`](#manage_page) | delete | `chapters:write` `panels:write` |
| [`manage_lettering`](#manage_lettering) | sensitive-write | `panels:write` |
| [`get_panel`](#get_panel) | read | `panels:read` |
| [`update_panel`](#update_panel) | sensitive-write | `panels:write` |
| [`manage_panel_outfits`](#manage_panel_outfits) | write | `panels:read` `panels:write` |
| [`get_panel_prompt`](#get_panel_prompt) | read | `panels:read` |
| [`prepare_page_prompts`](#prepare_page_prompts) | spend | `panels:write` `generations:run` |
| [`generate_panel`](#generate_panel) | spend | `generations:run` |
| [`coverage_sheet`](#coverage_sheet) | spend | `generations:run` |
| [`panel_image_tools`](#panel_image_tools) | spend | `panels:write` |
| [`find_duplicates`](#find_duplicates) | write | `panels:read` |
| [`compare_models`](#compare_models) | spend | `panels:read` |
| [`video_clips`](#video_clips) | spend | `panels:read` |
| [`manage_panel_artwork`](#manage_panel_artwork) | delete | `panels:read` `panels:write` |
| [`run_panel_check`](#run_panel_check) | spend | `panels:write` `generations:run` |
| [`manage_panel`](#manage_panel) | delete | `panels:write` |
| [`manage_layouts`](#manage_layouts) | write | `chapters:read` |
| [`list_comments`](#list_comments) | read | `panels:read` |
| [`post_comment`](#post_comment) | write | `panels:write` |
| [`resolve_comment`](#resolve_comment) | write | `panels:write` |
| [`assign_comment`](#assign_comment) | write | `panels:write` |
| [`get_image`](#get_image) | read | `panels:read` `library:read` `projects:read` |
| [`manage_assets`](#manage_assets) | delete | `projects:read` `projects:write` |
| [`asset_library`](#asset_library) | delete | `projects:read` |
| [`list_jobs`](#list_jobs) | read | `generations:read` |
| [`get_job`](#get_job) | read | `generations:read` |
| [`get_manual_prompt`](#get_manual_prompt) | read | `generations:read` |
| [`submit_manual_answer`](#submit_manual_answer) | write | `generations:run` |
| [`control_job`](#control_job) | spend | `generations:run` |
| [`estimate_bulk_generation`](#estimate_bulk_generation) | read | `generations:read` |
| [`run_bulk_generation`](#run_bulk_generation) | spend | `generations:run` |
| [`manage_batch`](#manage_batch) | spend | `generations:read` `generations:run` |
| [`generate_cover`](#generate_cover) | spend | `generations:run` |
| [`get_chapter_narration`](#get_chapter_narration) | read | `narration:read` |
| [`get_narration_status`](#get_narration_status) | read | `narration:read` |
| [`edit_narration`](#edit_narration) | delete | `narration:write` |
| [`run_narration_generation`](#run_narration_generation) | spend | `narration:write` `generations:run` |
| [`synthesize_narration`](#synthesize_narration) | spend | `narration:write` |
| [`run_narration_lint`](#run_narration_lint) | spend | `narration:write` `generations:run` |
| [`get_narration_qa`](#get_narration_qa) | read | `narration:read` |
| [`update_narration_finding`](#update_narration_finding) | write | `narration:write` |
| [`propose_narration_fix`](#propose_narration_fix) | spend | `narration:write` `generations:run` |
| [`apply_narration_fix`](#apply_narration_fix) | spend | `narration:write` |
| [`delete_narration_audio`](#delete_narration_audio) | delete | `narration:write` |
| [`get_timing`](#get_timing) | read | `narration:read` |
| [`apply_timing_fix`](#apply_timing_fix) | write | `narration:write` `panels:write` |
| [`retime_narration`](#retime_narration) | spend | `narration:write` `generations:run` |
| [`create_export`](#create_export) | sensitive-write | `exports:create` |
| [`edit_video`](#edit_video) | sensitive-write | `generations:run` |
| [`export_targets`](#export_targets) | read | `exports:read` |
| [`get_accessibility`](#get_accessibility) | read | `chapters:read` |
| [`get_provenance`](#get_provenance) | read | `exports:read` |
| [`suggest_shorts`](#suggest_shorts) | read | `exports:read` |
| [`suggest_repurpose`](#suggest_repurpose) | read | `exports:read` |
| [`write_social_copy`](#write_social_copy) | spend | `generations:run` `projects:write` |
| [`list_exports`](#list_exports) | read | `exports:read` |
| [`delete_exports`](#delete_exports) | delete | `exports:create` |
| [`estimate_production_run`](#estimate_production_run) | read | `projects:read` `generations:run` |
| [`get_staleness`](#get_staleness) | read | `projects:read` |
| [`get_project_health`](#get_project_health) | read | `projects:read` |
| [`keep_publishing_text`](#keep_publishing_text) | write | `projects:write` |
| [`keep_stale_chapter`](#keep_stale_chapter) | write | `chapters:write` |
| [`start_production_run`](#start_production_run) | spend | `generations:run` |
| [`update_production`](#update_production) | spend | `generations:run` |
| [`get_production_run`](#get_production_run) | read | `generations:read` |
| [`continue_production_run`](#continue_production_run) | spend | `generations:run` |
| [`cancel_production_run`](#cancel_production_run) | write | `generations:run` |
| [`list_experts`](#list_experts) | read | `experts:use` |
| [`manage_expert_chat`](#manage_expert_chat) | delete | `experts:use` |
| [`send_expert_message`](#send_expert_message) | spend | `experts:use` |
| [`answer_expert_reply`](#answer_expert_reply) | write | `experts:use` |
| [`retry_expert_reply`](#retry_expert_reply) | spend | `experts:use` |
| [`use_expert_reply`](#use_expert_reply) | spend | `experts:use` `projects:create` `projects:write` `story:write` |

### get_server_info

**服务器信息**

OpenManga 版本与构建、MCP 协议版本、答案 schema 名称、限制、本连接已授权的 scope/项目/审批模式，以及用户已保存的 AI 服务商密钥（只有 id 和类型，绝不含密钥内容），供 `ai` 参数使用。会话开始时先调用。只读。

- **Scopes:** none (any authenticated connection)
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/meta`, `GET /api/ai/options`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {}
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_answer_schema

**答案 schema**

手动（粘贴模式）任务可能要求的某一种答案格式的实时 JSON Schema，含每个字段的说明、带注释的 TypeScript 接口和完整示例。始终来自本服务器运行中的版本。只读。get_manual_prompt 已包含当前问题的格式；用本工具提前准备。

- **Scopes:** none (any authenticated connection)
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "name": {
      "type": "string",
      "enum": [
        "StoryAnalysis",
        "StoryRewrite",
        "AdScript",
        "ChapterOutline",
        "ScenePages",
        "PanelPromptDraft",
        "NarrationDraft",
        "NarrationLintReport",
        "NarrationFix",
        "StoryCoverageMap",
        "NarrationRetime",
        "SocialCopy",
        "ImageDescription",
        "PanelCheck",
        "YoutubePackage",
        "ProjectConcept",
        "ProjectPremise",
        "StoryOutline",
        "BibleExtraction",
        "TimelineExtraction",
        "LetteringTranslation",
        "VideoEditPlan",
        "ContinuityReport",
        "AgentPlan",
        "AgentStep"
      ]
    }
  },
  "required": [
    "name"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "name": {
      "type": "string"
    },
    "askedBy": {
      "type": "string"
    },
    "jsonSchema": {
      "type": "object",
      "propertyNames": {
        "type": "string"
      },
      "additionalProperties": {}
    },
    "interface": {
      "type": "string"
    },
    "example": {}
  },
  "required": [
    "name",
    "askedBy",
    "jsonSchema",
    "interface",
    "example"
  ],
  "additionalProperties": {}
}
```

</details>

### describe_api

**描述 REST API**

搜索 OpenManga 的 REST API 描述（来自实时 OpenAPI 注册表），了解某个操作做什么、接受什么。最多返回 20 个匹配操作，只有 `includeSchemas` 为 true 时才带 schema。仅作参考：动手要用 MCP 工具，没有通用 REST 调用工具。只读。

- **Scopes:** none (any authenticated connection)
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/docs/openapi.json`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "tag": {
      "description": "e.g. projects, stories, chapters, panels, generations, narration",
      "type": "string",
      "maxLength": 40
    },
    "path": {
      "description": "Substring of the path, e.g. /chapters/",
      "type": "string",
      "maxLength": 200
    },
    "method": {
      "type": "string",
      "enum": [
        "GET",
        "POST",
        "PATCH",
        "PUT",
        "DELETE"
      ]
    },
    "query": {
      "description": "Words to find in the summary",
      "type": "string",
      "maxLength": 100
    },
    "includeSchemas": {
      "default": false,
      "type": "boolean"
    }
  }
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "operations": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    },
    "total": {
      "type": "number"
    },
    "tags": {
      "type": "array",
      "items": {
        "type": "string"
      }
    }
  },
  "required": [
    "operations",
    "total",
    "tags"
  ]
}
```

</details>

### get_approval_request

**审批请求状态**

查询本连接创建的审批请求（pending_approval 结果中的 approvalRequestId）。返回 pending、executed（带原工具保存的结果——从它继续，不要再次调用原工具）、denied、expired、stale 或 failed。请在合理延迟后或用户说已决定时再查，绝不要密集轮询。只读。

- **Scopes:** none (any authenticated connection)
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "approvalRequestId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "approvalRequestId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### list_projects

**列出项目**

列出本连接可见的用户项目，按最近活动排序，含章节/分镜/生成数量与花费。分页（默认 25，最大 100）。详情用 get_project。只读。

- **Scopes:** `projects:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "status": {
      "default": "active",
      "type": "string",
      "enum": [
        "active",
        "archived",
        "trash",
        "all"
      ]
    },
    "limit": {
      "default": 25,
      "description": "Page size (max 100).",
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    },
    "offset": {
      "default": 0,
      "description": "Items to skip.",
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    }
  }
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "items": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "title": {
            "type": "string"
          },
          "projectType": {
            "type": "string"
          },
          "status": {
            "type": "string"
          }
        },
        "required": [
          "id",
          "title",
          "projectType",
          "status"
        ],
        "additionalProperties": {}
      }
    },
    "total": {
      "type": "number"
    },
    "offset": {
      "type": "number"
    },
    "limit": {
      "type": "number"
    },
    "nextOffset": {
      "type": [
        "number",
        "null"
      ]
    }
  },
  "required": [
    "items",
    "total",
    "offset",
    "limit",
    "nextOffset"
  ]
}
```

</details>

### get_project

**获取项目**

一个项目的概览：设置（格式、语言、预算、旁白、文字排版）、计数（章节、页面、分镜、有图分镜、角色、活跃任务、花费）与当前风格。只读。下一步：get_story、list_chapters、list_library。

- **Scopes:** `projects:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### list_channel_profiles

**列出频道配置**

用户的频道配置：发布身份（默认预设、目标时长、旁白音色与速度、图像质量、参考图与批量策略、品牌、缩略图风格、YouTube 标题规则、描述模板与标签、视频输出）。把配置 id 作为 create_project 的 profileId。只读。

- **Scopes:** `projects:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/channel-profiles`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {}
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "profiles": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    }
  },
  "required": [
    "profiles"
  ]
}
```

</details>

### create_project

**创建项目**

新建项目（可选带第一版故事文本 `story`）。需要连接有创建项目的权限；限定项目的连接会自动获得新项目。`format`：漫画页、竖向条漫或影片（16:9 镜头；`filmFrame` 为 9:16 时每个镜头都按竖屏规划绘制）。`profileId`（来自 list_channel_profiles）从频道配置起步。新项目默认 $5 预算上限。非异步。下一步：save_story_revision / run_story_analysis。

- **Scopes:** `projects:create`
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `project.create`
- **Wraps:** `POST /api/projects`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "description": {
      "default": "",
      "type": "string",
      "maxLength": 5000
    },
    "projectType": {
      "type": "string",
      "enum": [
        "manga",
        "manhwa",
        "webtoon",
        "comic",
        "illustrated_story"
      ]
    },
    "language": {
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "readingDirection": {
      "type": "string",
      "enum": [
        "ltr",
        "rtl",
        "vertical"
      ]
    },
    "colorMode": {
      "type": "string",
      "enum": [
        "full_color",
        "grayscale",
        "bw_manga"
      ]
    },
    "stylePresetKey": {
      "type": "string",
      "maxLength": 64
    },
    "customStyle": {
      "type": "string",
      "maxLength": 4000
    },
    "format": {
      "type": "string",
      "enum": [
        "comic",
        "film",
        "vertical"
      ]
    },
    "filmFrame": {
      "type": "string",
      "enum": [
        "16:9",
        "9:16"
      ]
    },
    "preset": {
      "type": "string",
      "maxLength": 80
    },
    "profileId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "story": {
      "type": "object",
      "properties": {
        "content": {
          "type": "string",
          "minLength": 1,
          "maxLength": 500000
        },
        "inputKind": {
          "default": "story",
          "type": "string",
          "enum": [
            "story",
            "chapter",
            "outline",
            "screenplay",
            "idea"
          ]
        },
        "title": {
          "default": "",
          "type": "string",
          "maxLength": 200
        }
      },
      "required": [
        "content"
      ]
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "title"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "project": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "project"
  ]
}
```

</details>

### update_project

**更新项目**

修改项目标题、描述、类型、语言、阅读方向、颜色模式或 `settings`（合并进当前设置：预算、旁白音色/速度、发音词典、文字排版默认值、图像质量、视频淡入淡出、水印、片头/片尾卡、hooks、音乐、广告简报等）。提高或清除预算上限属于敏感操作，可能需要用户批准。页面存在后格式不能改。

- **Scopes:** `projects:write`
- **Sensitivity:** sensitive-write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes
- **Annotations:** readOnly=false, destructive=true, idempotent=true, openWorld=false
- **Approval action keys:** `project.update`, `project.budget`, `project.storage_policy`, `project.owner_settings`
- **Wraps:** `PATCH /api/projects/:projectId`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "description": {
      "type": "string",
      "maxLength": 5000
    },
    "projectType": {
      "type": "string",
      "enum": [
        "manga",
        "manhwa",
        "webtoon",
        "comic",
        "illustrated_story"
      ]
    },
    "language": {
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "readingDirection": {
      "type": "string",
      "enum": [
        "ltr",
        "rtl",
        "vertical"
      ]
    },
    "colorMode": {
      "type": "string",
      "enum": [
        "full_color",
        "grayscale",
        "bw_manga"
      ]
    },
    "settings": {
      "type": "object",
      "properties": {
        "format": {
          "type": "string",
          "enum": [
            "comic",
            "film",
            "vertical"
          ]
        },
        "storage": {
          "type": "object",
          "properties": {
            "enabled": {
              "default": false,
              "type": "boolean"
            },
            "maxAgeDays": {
              "default": null,
              "anyOf": [
                {
                  "type": "integer",
                  "minimum": 1,
                  "maximum": 3650
                },
                {
                  "type": "null"
                }
              ]
            },
            "kindAges": {
              "type": "object",
              "propertyNames": {
                "type": "string",
                "enum": [
                  "render_cache",
                  "export",
                  "panel_version",
                  "audio_take",
                  "trash",
                  "prompt_reference"
                ]
              },
              "additionalProperties": {
                "anyOf": [
                  {
                    "type": "integer",
                    "minimum": 1,
                    "maximum": 3650
                  },
                  {
                    "type": "null"
                  }
                ]
              }
            },
            "capGb": {
              "default": null,
              "anyOf": [
                {
                  "type": "number",
                  "exclusiveMinimum": 0,
                  "maximum": 100000
                },
                {
                  "type": "null"
                }
              ]
            }
          }
        },
        "filmFrame": {
          "type": "string",
          "enum": [
            "16:9",
            "9:16"
          ]
        },
        "pageWidth": {
          "type": "integer",
          "minimum": 256,
          "maximum": 8000
        },
        "pageHeight": {
          "type": "integer",
          "minimum": 256,
          "maximum": 20000
        },
        "pageGutter": {
          "type": "number",
          "minimum": 0,
          "maximum": 0.1
        },
        "pageMargin": {
          "type": "number",
          "minimum": 0,
          "maximum": 0.2
        },
        "imageQuality": {
          "type": "string",
          "enum": [
            "low",
            "medium",
            "high"
          ]
        },
        "referencePolicy": {
          "type": "string",
          "enum": [
            "all",
            "main"
          ]
        },
        "batchPolicy": {
          "type": "string",
          "enum": [
            "interactive",
            "images",
            "hybrid",
            "cheapest"
          ]
        },
        "narrationVoice": {
          "type": "string"
        },
        "narrationSpeed": {
          "type": "number",
          "minimum": 0.5,
          "maximum": 2
        },
        "narrationWordsPerPanel": {
          "type": "integer",
          "minimum": 5,
          "maximum": 80
        },
        "targetRuntime": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "minutes": {
                  "type": "number",
                  "minimum": 1,
                  "maximum": 600
                },
                "wordsPerMinute": {
                  "default": 150,
                  "type": "integer",
                  "minimum": 80,
                  "maximum": 260
                },
                "minShotSeconds": {
                  "default": 4,
                  "type": "number",
                  "minimum": 1,
                  "maximum": 30
                },
                "maxShotSeconds": {
                  "default": 8,
                  "type": "number",
                  "minimum": 2,
                  "maximum": 60
                }
              },
              "required": [
                "minutes"
              ]
            },
            {
              "type": "null"
            }
          ]
        },
        "referenceMaxWidth": {
          "type": "integer",
          "minimum": 16,
          "maximum": 2048
        },
        "referenceMaxHeight": {
          "type": "integer",
          "minimum": 16,
          "maximum": 2048
        },
        "webtoonGap": {
          "type": "integer",
          "minimum": 0,
          "maximum": 1000
        },
        "webtoonChunkHeight": {
          "type": "integer",
          "minimum": 1000,
          "maximum": 40000
        },
        "webtoonWidth": {
          "type": "integer",
          "minimum": 320,
          "maximum": 2000
        },
        "worldNotes": {
          "type": "string"
        },
        "author": {
          "type": "string"
        },
        "youtubePackage": {
          "type": "object",
          "properties": {
            "titles": {
              "default": [],
              "maxItems": 8,
              "type": "array",
              "items": {
                "type": "string",
                "maxLength": 100
              }
            },
            "description": {
              "default": "",
              "type": "string",
              "maxLength": 4500
            },
            "tags": {
              "default": [],
              "maxItems": 30,
              "type": "array",
              "items": {
                "type": "string",
                "maxLength": 60
              }
            },
            "pinnedComment": {
              "default": "",
              "type": "string",
              "maxLength": 2000
            },
            "thumbnailHeadlines": {
              "default": [],
              "maxItems": 8,
              "type": "array",
              "items": {
                "type": "string",
                "maxLength": 60
              }
            }
          }
        },
        "publishingSources": {
          "type": "object",
          "properties": {
            "youtubeText": {
              "type": "string"
            },
            "youtubeTextAt": {
              "type": "string"
            },
            "thumbnailTitle": {
              "type": "string"
            }
          }
        },
        "thumbnail": {
          "type": "object",
          "properties": {
            "assetId": {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            "title": {
              "default": "",
              "type": "string",
              "maxLength": 120
            },
            "subtitle": {
              "default": "",
              "type": "string",
              "maxLength": 120
            },
            "side": {
              "default": "left",
              "type": "string",
              "enum": [
                "left",
                "right"
              ]
            }
          },
          "required": [
            "assetId"
          ]
        },
        "thumbnailStyle": {
          "type": "object",
          "properties": {
            "side": {
              "default": "left",
              "type": "string",
              "enum": [
                "left",
                "right"
              ]
            }
          }
        },
        "youtubeRules": {
          "type": "object",
          "properties": {
            "titleRules": {
              "default": "",
              "type": "string",
              "maxLength": 1000
            },
            "descriptionTemplate": {
              "default": "",
              "type": "string",
              "maxLength": 4000
            },
            "tags": {
              "default": [],
              "maxItems": 30,
              "type": "array",
              "items": {
                "type": "string",
                "minLength": 1,
                "maxLength": 60
              }
            }
          }
        },
        "channelProfile": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "format": "uuid",
                  "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
                },
                "name": {
                  "type": "string",
                  "maxLength": 80
                },
                "appliedAt": {
                  "type": "string"
                }
              },
              "required": [
                "id",
                "name",
                "appliedAt"
              ]
            },
            {
              "type": "null"
            }
          ]
        },
        "lettering": {
          "type": "object",
          "properties": {
            "autoPlace": {
              "type": "boolean"
            },
            "autoFit": {
              "type": "boolean"
            },
            "maxWidth": {
              "type": "number",
              "minimum": 0.1,
              "maximum": 1
            },
            "types": {
              "type": "object",
              "properties": {
                "normal": {
                  "type": "object",
                  "properties": {
                    "font": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 64
                    },
                    "fontSize": {
                      "type": "number",
                      "minimum": 4,
                      "maximum": 200
                    },
                    "lineHeight": {
                      "type": "number",
                      "minimum": 0.8,
                      "maximum": 3
                    },
                    "align": {
                      "type": "string",
                      "enum": [
                        "left",
                        "center",
                        "right"
                      ]
                    },
                    "padding": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 200
                    },
                    "background": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "textColor": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "borderColor": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "borderWidth": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 20
                    }
                  }
                },
                "thought": {
                  "type": "object",
                  "properties": {
                    "font": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 64
                    },
                    "fontSize": {
                      "type": "number",
                      "minimum": 4,
                      "maximum": 200
                    },
                    "lineHeight": {
                      "type": "number",
                      "minimum": 0.8,
                      "maximum": 3
                    },
                    "align": {
                      "type": "string",
                      "enum": [
                        "left",
                        "center",
                        "right"
                      ]
                    },
                    "padding": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 200
                    },
                    "background": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "textColor": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "borderColor": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "borderWidth": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 20
                    }
                  }
                },
                "shout": {
                  "type": "object",
                  "properties": {
                    "font": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 64
                    },
                    "fontSize": {
                      "type": "number",
                      "minimum": 4,
                      "maximum": 200
                    },
                    "lineHeight": {
                      "type": "number",
                      "minimum": 0.8,
                      "maximum": 3
                    },
                    "align": {
                      "type": "string",
                      "enum": [
                        "left",
                        "center",
                        "right"
                      ]
                    },
                    "padding": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 200
                    },
                    "background": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "textColor": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "borderColor": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "borderWidth": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 20
                    }
                  }
                },
                "whisper": {
                  "type": "object",
                  "properties": {
                    "font": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 64
                    },
                    "fontSize": {
                      "type": "number",
                      "minimum": 4,
                      "maximum": 200
                    },
                    "lineHeight": {
                      "type": "number",
                      "minimum": 0.8,
                      "maximum": 3
                    },
                    "align": {
                      "type": "string",
                      "enum": [
                        "left",
                        "center",
                        "right"
                      ]
                    },
                    "padding": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 200
                    },
                    "background": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "textColor": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "borderColor": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "borderWidth": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 20
                    }
                  }
                },
                "narration": {
                  "type": "object",
                  "properties": {
                    "font": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 64
                    },
                    "fontSize": {
                      "type": "number",
                      "minimum": 4,
                      "maximum": 200
                    },
                    "lineHeight": {
                      "type": "number",
                      "minimum": 0.8,
                      "maximum": 3
                    },
                    "align": {
                      "type": "string",
                      "enum": [
                        "left",
                        "center",
                        "right"
                      ]
                    },
                    "padding": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 200
                    },
                    "background": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "textColor": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "borderColor": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "borderWidth": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 20
                    }
                  }
                },
                "system": {
                  "type": "object",
                  "properties": {
                    "font": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 64
                    },
                    "fontSize": {
                      "type": "number",
                      "minimum": 4,
                      "maximum": 200
                    },
                    "lineHeight": {
                      "type": "number",
                      "minimum": 0.8,
                      "maximum": 3
                    },
                    "align": {
                      "type": "string",
                      "enum": [
                        "left",
                        "center",
                        "right"
                      ]
                    },
                    "padding": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 200
                    },
                    "background": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "textColor": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "borderColor": {
                      "type": "string",
                      "maxLength": 32
                    },
                    "borderWidth": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 20
                    }
                  }
                }
              }
            },
            "sfx": {
              "type": "object",
              "properties": {
                "font": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 64
                },
                "fontSize": {
                  "type": "number",
                  "minimum": 8,
                  "maximum": 400
                },
                "fill": {
                  "type": "string",
                  "maxLength": 32
                },
                "stroke": {
                  "type": "string",
                  "maxLength": 32
                },
                "strokeWidth": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 30
                },
                "opacity": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 1
                }
              }
            }
          }
        },
        "budgetUsd": {
          "anyOf": [
            {
              "type": "number",
              "minimum": 0,
              "maximum": 1000000
            },
            {
              "type": "null"
            }
          ]
        },
        "contentPolicyFallback": {
          "type": "object",
          "properties": {
            "enabled": {
              "default": false,
              "type": "boolean"
            },
            "credentialId": {
              "default": null,
              "anyOf": [
                {
                  "type": "string",
                  "format": "uuid",
                  "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
                },
                {
                  "type": "null"
                }
              ]
            },
            "provider": {
              "default": null,
              "anyOf": [
                {
                  "type": "string",
                  "maxLength": 40
                },
                {
                  "type": "null"
                }
              ]
            },
            "model": {
              "default": "",
              "type": "string",
              "maxLength": 200
            }
          }
        },
        "narrationPauseMs": {
          "type": "integer",
          "minimum": 0,
          "maximum": 5000
        },
        "sceneBreakPauseMs": {
          "type": "integer",
          "minimum": 0,
          "maximum": 10000
        },
        "narrationStyle": {
          "type": "string",
          "maxLength": 500
        },
        "pronunciation": {
          "maxItems": 500,
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "term": {
                "type": "string",
                "minLength": 1,
                "maxLength": 100
              },
              "spoken": {
                "type": "string",
                "minLength": 1,
                "maxLength": 200
              },
              "caseSensitive": {
                "default": false,
                "type": "boolean"
              },
              "wholeWord": {
                "default": true,
                "type": "boolean"
              }
            },
            "required": [
              "term",
              "spoken"
            ]
          }
        },
        "video": {
          "type": "object",
          "properties": {
            "fadeAtSceneBreaks": {
              "default": false,
              "type": "boolean"
            },
            "watermark": {
              "anyOf": [
                {
                  "type": "object",
                  "properties": {
                    "assetId": {
                      "type": "string",
                      "format": "uuid",
                      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
                    },
                    "corner": {
                      "default": "bottom-right",
                      "type": "string",
                      "enum": [
                        "top-left",
                        "top-right",
                        "bottom-left",
                        "bottom-right"
                      ]
                    },
                    "opacity": {
                      "default": 0.8,
                      "type": "number",
                      "minimum": 0.05,
                      "maximum": 1
                    },
                    "size": {
                      "default": 0.12,
                      "type": "number",
                      "minimum": 0.03,
                      "maximum": 0.4
                    }
                  },
                  "required": [
                    "assetId"
                  ]
                },
                {
                  "type": "null"
                }
              ]
            },
            "intro": {
              "anyOf": [
                {
                  "type": "object",
                  "properties": {
                    "title": {
                      "default": "",
                      "type": "string",
                      "maxLength": 120
                    },
                    "subtitle": {
                      "default": "",
                      "type": "string",
                      "maxLength": 200
                    },
                    "durationMs": {
                      "default": 3000,
                      "type": "integer",
                      "minimum": 1000,
                      "maximum": 15000
                    }
                  }
                },
                {
                  "type": "null"
                }
              ]
            },
            "outro": {
              "anyOf": [
                {
                  "type": "object",
                  "properties": {
                    "title": {
                      "default": "",
                      "type": "string",
                      "maxLength": 120
                    },
                    "subtitle": {
                      "default": "",
                      "type": "string",
                      "maxLength": 200
                    },
                    "durationMs": {
                      "default": 3000,
                      "type": "integer",
                      "minimum": 1000,
                      "maximum": 15000
                    }
                  }
                },
                {
                  "type": "null"
                }
              ]
            },
            "hooks": {
              "maxItems": 10,
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "id": {
                    "type": "string",
                    "format": "uuid",
                    "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
                  },
                  "label": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 60
                  },
                  "text": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 600
                  },
                  "panelIds": {
                    "minItems": 1,
                    "maxItems": 6,
                    "type": "array",
                    "items": {
                      "type": "string",
                      "format": "uuid",
                      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
                    }
                  },
                  "title": {
                    "default": "",
                    "type": "string",
                    "maxLength": 100
                  },
                  "thumbnailHeadline": {
                    "default": "",
                    "type": "string",
                    "maxLength": 60
                  }
                },
                "required": [
                  "id",
                  "label",
                  "text",
                  "panelIds"
                ]
              }
            },
            "chapterCards": {
              "maxItems": 200,
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "title": {
                    "default": "",
                    "type": "string",
                    "maxLength": 120
                  },
                  "subtitle": {
                    "default": "",
                    "type": "string",
                    "maxLength": 200
                  },
                  "durationMs": {
                    "default": 3000,
                    "type": "integer",
                    "minimum": 1000,
                    "maximum": 15000
                  },
                  "chapterId": {
                    "type": "string",
                    "format": "uuid",
                    "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
                  }
                },
                "required": [
                  "chapterId"
                ]
              }
            },
            "music": {
              "anyOf": [
                {
                  "type": "object",
                  "properties": {
                    "assetId": {
                      "type": "string",
                      "format": "uuid",
                      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
                    },
                    "volume": {
                      "default": 0.25,
                      "type": "number",
                      "minimum": 0,
                      "maximum": 1
                    },
                    "duck": {
                      "default": true,
                      "type": "boolean"
                    }
                  },
                  "required": [
                    "assetId"
                  ]
                },
                {
                  "type": "null"
                }
              ]
            },
            "output": {
              "type": "object",
              "properties": {
                "aspect": {
                  "default": "16:9",
                  "type": "string",
                  "enum": [
                    "16:9",
                    "9:16",
                    "1:1"
                  ]
                },
                "height": {
                  "default": 1080,
                  "anyOf": [
                    {
                      "type": "number",
                      "const": 720
                    },
                    {
                      "type": "number",
                      "const": 1080
                    },
                    {
                      "type": "number",
                      "const": 1440
                    }
                  ]
                }
              }
            }
          }
        },
        "edges": {
          "type": "object",
          "properties": {
            "page": {
              "type": "object",
              "properties": {
                "style": {
                  "default": "straight",
                  "type": "string",
                  "enum": [
                    "straight",
                    "wavy",
                    "torn",
                    "rough",
                    "brush",
                    "burnt"
                  ]
                },
                "size": {
                  "default": 0.5,
                  "type": "number",
                  "minimum": 0,
                  "maximum": 1
                }
              }
            },
            "panels": {
              "type": "object",
              "properties": {
                "style": {
                  "default": "straight",
                  "type": "string",
                  "enum": [
                    "straight",
                    "wavy",
                    "torn",
                    "rough",
                    "brush",
                    "burnt"
                  ]
                },
                "size": {
                  "default": 0.5,
                  "type": "number",
                  "minimum": 0,
                  "maximum": 1
                }
              }
            }
          }
        },
        "layouts": {
          "maxItems": 30,
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string",
                "format": "uuid",
                "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
              },
              "name": {
                "type": "string",
                "minLength": 1,
                "maxLength": 80
              },
              "frames": {
                "minItems": 1,
                "maxItems": 5,
                "type": "array",
                "items": {
                  "type": "object",
                  "properties": {
                    "x": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 1
                    },
                    "y": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 1
                    },
                    "width": {
                      "type": "number",
                      "exclusiveMinimum": 0,
                      "maximum": 1
                    },
                    "height": {
                      "type": "number",
                      "exclusiveMinimum": 0,
                      "maximum": 1
                    },
                    "points": {
                      "minItems": 3,
                      "maxItems": 24,
                      "type": "array",
                      "items": {
                        "type": "object",
                        "properties": {
                          "x": {
                            "type": "number",
                            "minimum": 0,
                            "maximum": 1
                          },
                          "y": {
                            "type": "number",
                            "minimum": 0,
                            "maximum": 1
                          }
                        },
                        "required": [
                          "x",
                          "y"
                        ]
                      }
                    },
                    "edge": {
                      "type": "object",
                      "properties": {
                        "style": {
                          "default": "straight",
                          "type": "string",
                          "enum": [
                            "straight",
                            "wavy",
                            "torn",
                            "rough",
                            "brush",
                            "burnt"
                          ]
                        },
                        "size": {
                          "default": 0.5,
                          "type": "number",
                          "minimum": 0,
                          "maximum": 1
                        }
                      }
                    }
                  },
                  "required": [
                    "x",
                    "y",
                    "width",
                    "height"
                  ]
                }
              },
              "readingDirection": {
                "default": "ltr",
                "type": "string",
                "enum": [
                  "ltr",
                  "rtl"
                ]
              }
            },
            "required": [
              "id",
              "name",
              "frames"
            ]
          }
        },
        "ad": {
          "type": "object",
          "properties": {
            "product": {
              "type": "string",
              "minLength": 2,
              "maxLength": 2000
            },
            "audience": {
              "default": "",
              "type": "string",
              "maxLength": 1000
            },
            "message": {
              "default": "",
              "type": "string",
              "maxLength": 1000
            },
            "offer": {
              "default": "",
              "type": "string",
              "maxLength": 500
            },
            "callToAction": {
              "default": "",
              "type": "string",
              "maxLength": 200
            },
            "notes": {
              "default": "",
              "type": "string",
              "maxLength": 2000
            },
            "lengthSeconds": {
              "default": 60,
              "type": "integer",
              "minimum": 10,
              "maximum": 600
            },
            "tone": {
              "default": "",
              "type": "string",
              "maxLength": 200
            }
          },
          "required": [
            "product"
          ]
        },
        "repurpose": {
          "type": "object",
          "properties": {
            "items": {
              "default": [],
              "maxItems": 40,
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "id": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 40
                  },
                  "kind": {
                    "type": "string",
                    "enum": [
                      "short",
                      "trailer",
                      "teaser",
                      "carousel",
                      "quote"
                    ]
                  },
                  "label": {
                    "default": "",
                    "type": "string",
                    "maxLength": 80
                  },
                  "panelIds": {
                    "default": [],
                    "maxItems": 100,
                    "type": "array",
                    "items": {
                      "type": "string",
                      "format": "uuid",
                      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
                    }
                  },
                  "lengthSeconds": {
                    "type": "integer",
                    "minimum": 15,
                    "maximum": 600
                  },
                  "aspect": {
                    "type": "string",
                    "enum": [
                      "16:9",
                      "9:16",
                      "1:1",
                      "4:5"
                    ]
                  },
                  "captions": {
                    "type": "string",
                    "enum": [
                      "off",
                      "bottom",
                      "center",
                      "two_line"
                    ]
                  },
                  "text": {
                    "default": "",
                    "type": "string",
                    "maxLength": 300
                  },
                  "title": {
                    "default": "",
                    "type": "string",
                    "maxLength": 150
                  },
                  "caption": {
                    "default": "",
                    "type": "string",
                    "maxLength": 2200
                  },
                  "hook": {
                    "default": "",
                    "type": "string",
                    "maxLength": 200
                  }
                },
                "required": [
                  "id",
                  "kind"
                ]
              }
            }
          }
        },
        "consistencyCheck": {
          "type": "object",
          "properties": {
            "enabled": {
              "default": false,
              "type": "boolean"
            },
            "credentialId": {
              "default": null,
              "anyOf": [
                {
                  "type": "string",
                  "format": "uuid",
                  "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
                },
                {
                  "type": "null"
                }
              ]
            },
            "model": {
              "default": "",
              "type": "string",
              "maxLength": 200
            },
            "checks": {
              "default": {},
              "type": "object",
              "propertyNames": {
                "type": "string",
                "enum": [
                  "headcount",
                  "identity",
                  "outfit",
                  "props",
                  "location",
                  "expression",
                  "pose",
                  "framing",
                  "anatomy",
                  "text",
                  "style",
                  "palette",
                  "covered_faces"
                ]
              },
              "additionalProperties": {
                "type": "string",
                "enum": [
                  "off",
                  "flag",
                  "regenerate_once",
                  "regenerate_budget"
                ]
              }
            },
            "autoFixBudgetUsd": {
              "default": 2,
              "type": "number",
              "minimum": 0,
              "maximum": 10000
            }
          }
        }
      }
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "project": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "project"
  ]
}
```

</details>

### set_project_status

**归档 / 回收 / 恢复项目**

归档/取消归档、移到回收站或从回收站恢复项目。回收站会将其移出日常使用（delete 类，可能需要批准）。永久删除请用 delete_project。

- **Scopes:** `projects:write`
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes
- **Annotations:** readOnly=false, destructive=true, idempotent=true, openWorld=false
- **Approval action keys:** `project.archive`, `project.unarchive`, `project.trash`, `project.restore`
- **Wraps:** `POST /api/projects/:projectId/status`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "action": {
      "type": "string",
      "enum": [
        "archive",
        "unarchive",
        "trash",
        "restore"
      ]
    }
  },
  "required": [
    "projectId",
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "project": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "project"
  ]
}
```

</details>

### delete_project

**永久删除项目**

永久删除已在回收站中的项目及其所有文件。不可撤销。始终是 delete 类操作（可能需要用户批准）。

- **Scopes:** `projects:write`
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `project.delete`
- **Wraps:** `DELETE /api/projects/:projectId`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "ok": {
      "type": "boolean"
    }
  },
  "required": [
    "ok"
  ]
}
```

</details>

### duplicate_project

**复制项目**

把项目深拷贝为新项目（故事、角色、章节、页面、分镜、画面参考）。需要创建项目权限；敏感（可能需要批准）。副本会授权给本连接。

- **Scopes:** `projects:read`, `projects:create`
- **Sensitivity:** sensitive-write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `project.duplicate`
- **Wraps:** `POST /api/projects/:projectId/duplicate`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "project": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "project"
  ]
}
```

</details>

### search_project

**搜索项目**

按文本搜索一个项目中的角色、地点、道具、章节、场景和分镜。只读。

- **Scopes:** `projects:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/search`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "q": {
      "type": "string",
      "minLength": 1,
      "maxLength": 100
    }
  },
  "required": [
    "projectId",
    "q"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_project_checks

**就绪 / 预检**

check=readiness：导出会缺什么（缺少画面、旁白覆盖与音频、草稿或已被取代的版本）以及用户是否有可用的服务商密钥。check=preflight：图像生成前的试运行（敏感词、过期或缺失的参考图、灯光问题）。check=shot_variety：按章节找出阅读顺序中重复的镜头运行。可限定到章节或页面。只读；批量生成或导出前运行。

- **Scopes:** `projects:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/readiness`, `GET /api/projects/:projectId/preflight`, `GET /api/projects/:projectId/shot-variety`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "check": {
      "type": "string",
      "enum": [
        "readiness",
        "preflight",
        "shot_variety"
      ]
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "pageId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "language": {
      "type": "string",
      "maxLength": 16
    }
  },
  "required": [
    "projectId",
    "check"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_project_usage

**项目用量与成本**

项目的 AI 用量与预估成本明细（按类型、服务商和模型）及其预算。只读。

- **Scopes:** `usage:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/usage`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_youtube_stats

**YouTube 数据**

项目已发布视频在 YouTube 上的表现。不带 linkId：每个已关联视频（正片或 Short、其频道、来源导出或 Short）的当前观看、点赞和评论，已连接频道的缩略图展示总量、发布后 48 小时曲线，以及跨视频、正片与 Short、各频道的汇总。带 linkId：该视频的每日历史（分析数据或快照）与每日展示与点击率。关联视频和连接频道在应用内完成。只读。

- **Scopes:** `stats:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/youtube`, `GET /api/projects/:projectId/youtube/links/:linkId/history`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "linkId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### project_storage

**项目存储策略**

项目自己的存储策略与上限。get：策略、已存字节、可删除的类型与试运行。set（所有者）：{ enabled, maxAgeDays, kindAges, capGb }，在每小时维护时应用；超出上限时 AI 工作与导出会被拒绝。apply（所有者）：执行试运行列出的删除（delete 类，可能需要批准）。分镜实际使用的画面、已批准画面、参考图、上传文件与使用中的旁白永不删除。

- **Scopes:** `projects:read` — per action, see description
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `project.storage_policy`, `project.storage_apply`
- **Wraps:** `GET /api/projects/:projectId/storage`, `PUT /api/projects/:projectId/storage`, `POST /api/projects/:projectId/storage/apply`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "get",
        "set",
        "apply"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "policy": {
      "type": "object",
      "properties": {
        "enabled": {
          "default": false,
          "type": "boolean"
        },
        "maxAgeDays": {
          "default": null,
          "anyOf": [
            {
              "type": "integer",
              "minimum": 1,
              "maximum": 3650
            },
            {
              "type": "null"
            }
          ]
        },
        "kindAges": {
          "type": "object",
          "propertyNames": {
            "type": "string",
            "enum": [
              "render_cache",
              "export",
              "panel_version",
              "audio_take",
              "trash",
              "prompt_reference"
            ]
          },
          "additionalProperties": {
            "anyOf": [
              {
                "type": "integer",
                "minimum": 1,
                "maximum": 3650
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "capGb": {
          "default": null,
          "anyOf": [
            {
              "type": "number",
              "exclusiveMinimum": 0,
              "maximum": 100000
            },
            {
              "type": "null"
            }
          ]
        }
      }
    }
  },
  "required": [
    "action",
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### prompt_lab

**提示词实验室**

项目对自己内置提示词的规则（章节规划、分镜提示词、旁白；以及追加到分镜图像提示词的额外规则）。list：本项目格式可改写的提示词、内置规则、当前版本与全部版本。preview：按规则编译的提示词及其与内置版的差异。save：把规则保存为下一个版本并启用。activate：启用某个版本，0 表示回到内置。模板头、数据规则和答案格式永远不能改。

- **Scopes:** `projects:read` — per action, see description
- **Sensitivity:** sensitive-write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `prompt.override`
- **Wraps:** `GET /api/projects/:projectId/prompt-lab`, `POST /api/projects/:projectId/prompt-lab/:name`, `POST /api/projects/:projectId/prompt-lab/:name/activate`, `POST /api/projects/:projectId/prompt-lab/:name/preview`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "list",
        "preview",
        "save",
        "activate"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "template": {
      "description": "For preview, save and activate: a name from list.",
      "type": "string",
      "maxLength": 40
    },
    "rules": {
      "type": "string",
      "maxLength": 30000
    },
    "note": {
      "type": "string",
      "maxLength": 200
    },
    "version": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "panelIds": {
      "maxItems": 3,
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      }
    }
  },
  "required": [
    "action",
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### list_series

**列出系列**

用户的系列：共享一个素材库（角色、地点、道具、风格、故事圣经）与频道配置的项目。每个系列有 libraryProjectId（用常规项目工具读写的素材库项目）和集数。只读；需要能访问全部项目的连接。

- **Scopes:** `projects:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/series`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {}
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "series": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    }
  },
  "required": [
    "series"
  ]
}
```

</details>

### get_series

**获取系列**

系列看板：每集的状态、章节、已绘分镜、花费、导出、未解决评论和 `behind`（尚未同步的素材库条目、风格或事实），以及总计和素材库计数。带 `appearances` 时，改为列出该素材条目在各集中的全部出场。只读。

- **Scopes:** `projects:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/series/:id`, `GET /api/series/:id/appearances`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "seriesId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "appearances": {
      "type": "object",
      "properties": {
        "kind": {
          "type": "string",
          "enum": [
            "character",
            "location",
            "prop"
          ]
        },
        "id": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        }
      },
      "required": [
        "kind",
        "id"
      ]
    }
  },
  "required": [
    "seriesId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### manage_series

**管理系列**

创建与运营系列。create 创建一个系列及其素材库项目；update 修改系列与公开阅读页；add_episode 新建一集项目；adopt 把已有项目设为下一集；detach 解除关联；sync 让各集与素材库同步；split 按章节标题把长故事拆成多集（不带 confirm 时只预览）。创建项目需要权限；操作可能需要用户批准。

- **Scopes:** `projects:write` — per action, see description
- **Sensitivity:** sensitive-write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `series.manage`, `series.publish`
- **Wraps:** `POST /api/series`, `PATCH /api/series/:id`, `POST /api/series/:id/episodes`, `POST /api/series/:id/adopt`, `POST /api/series/:id/episodes/:projectId/detach`, `POST /api/series/:id/sync`, `POST /api/series/:id/split`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "create",
        "update",
        "add_episode",
        "adopt",
        "detach",
        "sync",
        "split"
      ]
    },
    "seriesId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "title": {
      "type": "string",
      "maxLength": 200
    },
    "description": {
      "type": "string",
      "maxLength": 5000
    },
    "channelProfileId": {
      "anyOf": [
        {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        {
          "type": "null"
        }
      ]
    },
    "visibility": {
      "type": "string",
      "enum": [
        "off",
        "unlisted",
        "public"
      ]
    },
    "publicSlug": {
      "type": "string",
      "maxLength": 60
    },
    "projectType": {
      "type": "string",
      "maxLength": 40
    },
    "format": {
      "type": "string",
      "maxLength": 20
    },
    "story": {
      "type": "string",
      "maxLength": 2000000
    },
    "perEpisode": {
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "applyProfile": {
      "type": "boolean"
    },
    "confirm": {
      "type": "boolean"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_story

**故事概览**

项目的故事修订（元数据和长度，最新在前）与分析（状态和 id，不含完整结果）。正文用 get_story_revision，分析用 get_story_analysis。只读。

- **Scopes:** `story:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/story`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "revisions": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    },
    "analyses": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    },
    "latestRevisionId": {
      "type": [
        "string",
        "null"
      ]
    }
  },
  "required": [
    "revisions",
    "analyses",
    "latestRevisionId"
  ]
}
```

</details>

### get_story_revision

**读取故事修订**

一版故事修订的文本，每次最多 50000 字符（用 offset 继续读取）。只读。

- **Scopes:** `story:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/story-revisions/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "revisionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    }
  },
  "required": [
    "revisionId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### save_story_revision

**保存故事修订**

在项目中新建一版故事修订（projectId），或编辑已有修订（revisionId）。编辑已锁定（已分析）的修订会分叉出新修订，结果里有 `forked`。传入读取时的 baseSha256 可拒绝覆盖他人更新的编辑。非异步。下一步：run_story_analysis。

- **Scopes:** `story:write`
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `story_revision.create`, `story_revision.edit`
- **Wraps:** `POST /api/projects/:projectId/story/revisions`, `PATCH /api/story-revisions/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "description": "Create a new revision in this project.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "revisionId": {
      "description": "Edit this revision instead.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "content": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500000
    },
    "title": {
      "default": "",
      "type": "string",
      "maxLength": 200
    },
    "inputKind": {
      "type": "string",
      "enum": [
        "story",
        "chapter",
        "outline",
        "screenplay",
        "idea"
      ]
    },
    "baseSha256": {
      "type": "string"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  }
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "revision": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "revision"
  ],
  "additionalProperties": {}
}
```

</details>

### run_story_analysis

**分析故事**

为一个故事修订排队分析：提出角色、地点、道具和章节（StoryAnalysis），并锁定该修订。异步：立即返回任务，轮询 get_job。ai.manual=true 时无需密钥、不花钱，任务进入 awaiting_input：用 get_manual_prompt 取出提示，再用 submit_manual_answer 提交 StoryAnalysis。使用服务商时消耗用户额度（可能需要批准）。完成后用 get_story_analysis 审阅，必要时 edit_story_analysis，再 apply_story_analysis。

- **Scopes:** `story:write`, `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `story.analyze`
- **Wraps:** `POST /api/story-revisions/:id/analyze`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "revisionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "batch": {
      "type": "boolean"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "revisionId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "analysis": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    },
    "job": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "analysis",
    "job"
  ]
}
```

</details>

### get_story_analysis

**获取故事分析**

一个已完成分析及其完整结果。diff=true 会给出应用后的变化（保留、改名、新增和删除的章节及其页面与画面；角色、地点和道具的增删）：在已有章节的项目上执行 apply_story_analysis 前先展示给用户。应用永不删除任何内容。只读。

- **Scopes:** `story:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/story-analyses/:id`, `GET /api/story-analyses/:id/diff`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "analysisId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "diff": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "analysisId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "analysis": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "analysis"
  ],
  "additionalProperties": {}
}
```

</details>

### edit_story_analysis

**编辑故事分析**

应用前替换已完成分析的结果（整个 StoryAnalysis 对象；见 get_answer_schema）。按服务商答案的同一标准校验。此时不创建任何内容；apply_story_analysis 才创建。

- **Scopes:** `story:write`
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes
- **Annotations:** readOnly=false, destructive=false, idempotent=true, openWorld=false
- **Approval action keys:** `story_analysis.edit`
- **Wraps:** `PATCH /api/story-analyses/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "analysisId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "result": {
      "type": "object",
      "propertyNames": {
        "type": "string"
      },
      "additionalProperties": {},
      "description": "The complete StoryAnalysis object (get_answer_schema StoryAnalysis)."
    }
  },
  "required": [
    "analysisId",
    "result"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "analysis": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "analysis"
  ]
}
```

</details>

### apply_story_analysis

**应用故事分析**

创建已完成分析提出的角色（含版本与服装）、地点、道具和章节。一次创建大量实体，属敏感操作（可能需要用户批准）。在已有章节的项目上，它是增量的：有页面的章节按标题或位置保留匹配，新章节就地插入，不删除任何内容；先读 get_story_analysis diff=true。下一步：list_chapters，然后对新章节 run_chapter_plan。

- **Scopes:** `story:write`, `library:write`, `chapters:write`
- **Sensitivity:** sensitive-write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `story_analysis.apply`
- **Wraps:** `POST /api/story-analyses/:id/apply`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "analysisId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "analysisId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "created": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "created"
  ]
}
```

</details>

### run_story_rewrite

**改写故事**

按 `instruction` 排队 AI 改写一个修订；结果是新修订（原修订保留）。异步：返回任务，轮询 get_job。手动模式（ai.manual=true）通过 get_manual_prompt / submit_manual_answer 索取 StoryRewrite 答案；服务商运行会消耗额度。

- **Scopes:** `story:write`, `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `story.rewrite`
- **Wraps:** `POST /api/story-revisions/:id/rewrite`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "revisionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "instruction": {
      "type": "string",
      "minLength": 3,
      "maxLength": 4000
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "batch": {
      "type": "boolean"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "revisionId",
    "instruction"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "job": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "job"
  ],
  "additionalProperties": {}
}
```

</details>

### write_ad_script

**撰写广告脚本**

AI 视频广告：根据简报撰写脚本（product 必填；受众、核心信息、优惠、行动号召、备注、时长 10-600 秒、基调）。脚本按长度节奏写出场景（VISUAL、VOICEOVER、ON SCREEN），保存为新故事修订，可像普通故事一样分析和规划；简报保存在项目设置中。异步：返回任务，轮询 get_job。手动模式索取 AdScript 答案；服务商运行消耗额度。

- **Scopes:** `story:write`, `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `story.ad_script`
- **Wraps:** `POST /api/projects/:id/ad-script`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "brief": {
      "type": "object",
      "properties": {
        "product": {
          "type": "string",
          "minLength": 2,
          "maxLength": 2000
        },
        "audience": {
          "default": "",
          "type": "string",
          "maxLength": 1000
        },
        "message": {
          "default": "",
          "type": "string",
          "maxLength": 1000
        },
        "offer": {
          "default": "",
          "type": "string",
          "maxLength": 500
        },
        "callToAction": {
          "default": "",
          "type": "string",
          "maxLength": 200
        },
        "notes": {
          "default": "",
          "type": "string",
          "maxLength": 2000
        },
        "lengthSeconds": {
          "default": 60,
          "type": "integer",
          "minimum": 10,
          "maximum": 600
        },
        "tone": {
          "default": "",
          "type": "string",
          "maxLength": 200
        }
      },
      "required": [
        "product"
      ]
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "projectId",
    "brief"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "job": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "job"
  ],
  "additionalProperties": {}
}
```

</details>

### get_story_coverage

**故事覆盖报告**

项目最新的故事覆盖报告：被遗漏、被多章重复讲述、或分镜占比与其权重严重不符的原文段落，每项含原文位置与对应章节场景；还有各章的原文/分镜/旁白占比，以及报告后故事或计划是否已变化（stale）。只读；run_story_coverage 生成新报告。

- **Scopes:** `story:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/story/coverage`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### run_story_coverage

**检查故事覆盖**

排队故事覆盖检查：把已应用的故事修订逐部分映射到章节与场景。异步：返回任务，轮询 get_job，然后读 get_story_coverage。手动模式按原文每个部分索取 StoryCoverageMap；服务商运行消耗额度。

- **Scopes:** `story:read`, `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `story.coverage`
- **Wraps:** `POST /api/projects/:projectId/story/coverage`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "storyRevisionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "job": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "job"
  ],
  "additionalProperties": {}
}
```

</details>

### get_story_bible

**获取故事圣经**

项目的故事圣经：事实（类型、主体、文本、章节范围、fixed 硬性规则、visual 可画面化）和角色状态（伤病、外观、服装、物品、地点、身份或知识，从某章某场起），以及它们引用的章节与角色和最近一次提取任务。带 chapterId（和 sceneNumber）时，还会给出该章规划与旁白实际收到的内容。只读。

- **Scopes:** `story:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/bible`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "sceneNumber": {
      "type": "integer",
      "minimum": 1,
      "maximum": 9007199254740991
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### manage_story_bible

**编辑故事圣经**

add_fact / edit_fact / delete_fact / add_state / edit_state / delete_state。生效中的事实和状态从此刻起进入章节规划、分镜提示词、旁白和画面生成。删除属 delete 类（可能需要批准）。

- **Scopes:** `story:write`
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `bible.fact.create`, `bible.fact.update`, `bible.fact.delete`, `bible.state.create`, `bible.state.update`, `bible.state.delete`
- **Wraps:** `POST /api/projects/:projectId/bible/facts`, `PATCH /api/bible-facts/:id`, `DELETE /api/bible-facts/:id`, `POST /api/projects/:projectId/bible/states`, `PATCH /api/character-states/:id`, `DELETE /api/character-states/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "add_fact",
        "edit_fact",
        "delete_fact",
        "add_state",
        "edit_state",
        "delete_state"
      ]
    },
    "projectId": {
      "description": "For add_fact and add_state.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "id": {
      "description": "The fact or state, for edit and delete.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "fact": {
      "type": "object",
      "properties": {
        "kind": {
          "type": "string",
          "enum": [
            "character",
            "relationship",
            "power",
            "organisation",
            "place",
            "object",
            "term",
            "rule"
          ]
        },
        "subject": {
          "type": "string",
          "maxLength": 200
        },
        "text": {
          "type": "string",
          "minLength": 1,
          "maxLength": 1000
        },
        "fixed": {
          "type": "boolean"
        },
        "visual": {
          "type": "boolean"
        },
        "fromChapterId": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        },
        "untilChapterId": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        }
      }
    },
    "state": {
      "type": "object",
      "properties": {
        "characterId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "kind": {
          "type": "string",
          "enum": [
            "injury",
            "look",
            "outfit",
            "item",
            "location",
            "rank",
            "knowledge",
            "other"
          ]
        },
        "text": {
          "type": "string",
          "minLength": 1,
          "maxLength": 1000
        },
        "chapterId": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        },
        "sceneNumber": {
          "anyOf": [
            {
              "type": "integer",
              "minimum": 1,
              "maximum": 1000
            },
            {
              "type": "null"
            }
          ]
        },
        "untilChapterId": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        },
        "outfitId": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        }
      }
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### run_bible_extraction

**从故事提取圣经**

排队文本任务：从项目章节（或某一章）及其章节记忆中提出故事圣经事实和角色状态。不保存任何内容：在 get_job 的 result.data（或 get_story_bible 的 extraction）中审阅，再 apply_bible_extraction。异步：返回任务，轮询 get_job。ai.manual=true 时无需服务商，等待 BibleExtraction 答案；服务商运行消耗额度。

- **Scopes:** `story:write`, `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `bible.extract`
- **Wraps:** `POST /api/projects/:projectId/bible/extract`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "chapterId": {
      "description": "Only this chapter; omitted for all chapters.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "batch": {
      "type": "boolean"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "job": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "job"
  ],
  "additionalProperties": {}
}
```

</details>

### apply_bible_extraction

**应用圣经提取**

把已完成提取的事实和状态保存进故事圣经：全部，或传入你审阅过的列表。未指名角色或章节的条目会被跳过并列出。重复应用会被拒绝（409 already_applied），除非 again=true。非异步。

- **Scopes:** `story:write`
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `bible.extraction.apply`
- **Wraps:** `POST /api/bible-extractions/:id/apply`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "jobId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "facts": {
      "maxItems": 300,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "kind": {
            "type": "string",
            "enum": [
              "character",
              "relationship",
              "power",
              "organisation",
              "place",
              "object",
              "term",
              "rule"
            ]
          },
          "subject": {
            "default": "",
            "type": "string",
            "maxLength": 200
          },
          "text": {
            "type": "string",
            "minLength": 1,
            "maxLength": 1000
          },
          "fromChapter": {
            "anyOf": [
              {
                "type": "integer",
                "minimum": 1,
                "maximum": 10000
              },
              {
                "type": "null"
              }
            ]
          },
          "untilChapter": {
            "anyOf": [
              {
                "type": "integer",
                "minimum": 1,
                "maximum": 10000
              },
              {
                "type": "null"
              }
            ]
          },
          "fixed": {
            "default": false,
            "type": "boolean"
          },
          "visual": {
            "default": false,
            "type": "boolean"
          }
        },
        "required": [
          "kind",
          "text"
        ]
      }
    },
    "states": {
      "maxItems": 300,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "character": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200
          },
          "kind": {
            "type": "string",
            "enum": [
              "injury",
              "look",
              "outfit",
              "item",
              "location",
              "rank",
              "knowledge",
              "other"
            ]
          },
          "text": {
            "type": "string",
            "minLength": 1,
            "maxLength": 1000
          },
          "fromChapter": {
            "anyOf": [
              {
                "type": "integer",
                "minimum": 1,
                "maximum": 10000
              },
              {
                "type": "null"
              }
            ]
          },
          "fromScene": {
            "anyOf": [
              {
                "type": "integer",
                "minimum": 1,
                "maximum": 1000
              },
              {
                "type": "null"
              }
            ]
          },
          "untilChapter": {
            "anyOf": [
              {
                "type": "integer",
                "minimum": 1,
                "maximum": 10000
              },
              {
                "type": "null"
              }
            ]
          },
          "outfit": {
            "anyOf": [
              {
                "type": "string",
                "maxLength": 200
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "character",
          "kind",
          "text"
        ]
      }
    },
    "again": {
      "type": "boolean"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "jobId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_timeline

**获取故事时间线**

故事时间线：按故事时间排序的事件（闪回放在实际发生处），每个含 when、day（故事日编号）、距上一有日期事件的时间、outOfOrder、角色年龄（来自出生事件）以及讲述它的章节和场景；还有故事圣经角色状态所对应的事件与最近提取任务。只读。

- **Scopes:** `story:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/timeline`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "events": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    }
  },
  "required": [
    "events"
  ],
  "additionalProperties": {}
}
```

</details>

### manage_timeline

**编辑故事时间线**

新增、编辑、删除或重排故事时间线事件。add：事件字段（title 必填；day 用于经过时间与年龄；kind 为 birth 且给一个角色时给出其年龄；chapterId 与 sceneNumber 表示讲述位置；after 表示插入位置）。edit、delete、reorder（按故事时间顺序，每个事件一次）。非异步。

- **Scopes:** `story:write`
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `timeline.event.create`, `timeline.event.update`, `timeline.event.delete`, `timeline.order`
- **Wraps:** `POST /api/projects/:projectId/timeline/events`, `PATCH /api/timeline-events/:id`, `DELETE /api/timeline-events/:id`, `POST /api/projects/:projectId/timeline/order`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "add",
        "edit",
        "delete",
        "reorder"
      ]
    },
    "projectId": {
      "description": "For add and reorder.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "id": {
      "description": "The event, for edit and delete.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "event": {
      "description": "For add (title required) and edit: only the fields given change.",
      "type": "object",
      "properties": {
        "kind": {
          "type": "string",
          "enum": [
            "event",
            "birth"
          ]
        },
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "description": {
          "type": "string",
          "maxLength": 1000
        },
        "when": {
          "type": "string",
          "maxLength": 120
        },
        "day": {
          "anyOf": [
            {
              "type": "number",
              "minimum": -10000000,
              "maximum": 10000000
            },
            {
              "type": "null"
            }
          ]
        },
        "chapterId": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        },
        "sceneNumber": {
          "anyOf": [
            {
              "type": "integer",
              "minimum": 1,
              "maximum": 1000
            },
            {
              "type": "null"
            }
          ]
        },
        "characterIds": {
          "maxItems": 30,
          "type": "array",
          "items": {
            "type": "string",
            "format": "uuid",
            "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
          }
        },
        "after": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        }
      }
    },
    "ids": {
      "description": "For reorder.",
      "maxItems": 2000,
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      }
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### run_timeline_extraction

**从故事提取时间线**

排队文本任务：从项目章节（或某一章）提出故事时间线：按故事时间排序的事件、when、day、出生与讲述章节。不保存：在 get_job 的 result.data（或 get_timeline 的 extraction）中审阅，再 apply_timeline_extraction。异步：返回任务，轮询 get_job。手动模式等待 TimelineExtraction 答案；服务商运行消耗额度。

- **Scopes:** `story:write`, `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `timeline.extract`
- **Wraps:** `POST /api/projects/:projectId/timeline/extract`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "chapterId": {
      "description": "Only this chapter; omitted for all chapters.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "batch": {
      "type": "boolean"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "job": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "job"
  ],
  "additionalProperties": {}
}
```

</details>

### apply_timeline_extraction

**应用时间线提取**

把已完成提取的事件保存进时间线：全部或传入审阅过的列表。有日期的事件按 day 合并。匹配不到的角色或章节会列在 skipped。重复应用会被拒绝（409），除非 again=true。非异步。

- **Scopes:** `story:write`
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `timeline.extraction.apply`
- **Wraps:** `POST /api/timeline-extractions/:id/apply`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "jobId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "events": {
      "maxItems": 300,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "kind": {
            "default": "event",
            "type": "string",
            "enum": [
              "event",
              "birth"
            ]
          },
          "title": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200
          },
          "description": {
            "default": "",
            "type": "string",
            "maxLength": 1000
          },
          "when": {
            "default": "",
            "type": "string",
            "maxLength": 120
          },
          "day": {
            "anyOf": [
              {
                "type": "number",
                "minimum": -10000000,
                "maximum": 10000000
              },
              {
                "type": "null"
              }
            ]
          },
          "chapter": {
            "anyOf": [
              {
                "type": "integer",
                "minimum": 1,
                "maximum": 10000
              },
              {
                "type": "null"
              }
            ]
          },
          "scene": {
            "anyOf": [
              {
                "type": "integer",
                "minimum": 1,
                "maximum": 1000
              },
              {
                "type": "null"
              }
            ]
          },
          "characters": {
            "default": [],
            "maxItems": 30,
            "type": "array",
            "items": {
              "type": "string",
              "minLength": 1,
              "maxLength": 200
            }
          }
        },
        "required": [
          "kind",
          "title"
        ]
      }
    },
    "again": {
      "type": "boolean"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "jobId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### run_continuity_check

**检查连续性**

把一章（chapterId）或所有有分镜或旁白的章节与故事圣经（事实、角色状态、固定规则）及相邻章节比较：每章一个文本任务。不带 confirm=true 时只返回章节数与预估成本；带上则排队任务（异步；轮询 get_job，再读 get_continuity_report）。新的发现会替换该章未解决的发现；每条固定规则得到 pass/warn/fail。手动模式每章索取 ContinuityReport；服务商运行消耗额度。

- **Scopes:** `story:read`, `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `continuity.check`
- **Wraps:** `POST /api/projects/:projectId/continuity-checks`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "confirm": {
      "default": false,
      "type": "boolean"
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "batch": {
      "type": "boolean"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_continuity_report

**获取连续性报告**

项目的连续性问题（严重程度、说明、被引用的台词或节拍、矛盾的圣经条目或相邻章节、位置、状态 open/fixed/ignored/explained）以及每条固定规则在各章最新检查中的 pass/warn/fail。可按 chapterId 与 status 过滤。只读。

- **Scopes:** `story:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/continuity`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "status": {
      "default": "open",
      "type": "string",
      "enum": [
        "open",
        "resolved",
        "all"
      ]
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### list_library

**列出角色、世界观与风格**

kind=characters：角色及其当前版本、状态与参考图就绪情况。kind=locations / props：世界观实体。kind=styles：项目风格版本与参考图。kind=style_presets：内置预设。只读。

- **Scopes:** `library:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/characters`, `GET /api/projects/:projectId/locations`, `GET /api/projects/:projectId/props`, `GET /api/projects/:projectId/style`, `GET /api/style-presets`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "kind": {
      "type": "string",
      "enum": [
        "characters",
        "locations",
        "props",
        "styles",
        "style_presets"
      ]
    },
    "trash": {
      "default": false,
      "description": "Characters only: list trashed ones instead.",
      "type": "boolean"
    }
  },
  "required": [
    "projectId",
    "kind"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_library_item

**获取角色 / 地点 / 道具**

一个角色、地点或道具及其全部版本（draft / approved / locked / superseded）、参考图，角色还含别名与服装。只读。

- **Scopes:** `library:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/characters/:id`, `GET /api/locations/:id`, `GET /api/props/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "kind": {
      "type": "string",
      "enum": [
        "character",
        "location",
        "prop"
      ]
    },
    "id": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "kind",
    "id"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### create_library_item

**创建角色 / 地点 / 道具**

向项目添加一个角色（名称、定位、视觉设定字段、别名）、地点或道具，并带第一个草稿版本。普通写操作。描述字段与 get_answer_schema 中 StoryAnalysis 解释的一致。

- **Scopes:** `library:write`
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `character.create`, `location.create`, `prop.create`
- **Wraps:** `POST /api/projects/:projectId/characters`, `POST /api/projects/:projectId/locations`, `POST /api/projects/:projectId/props`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "kind": {
      "type": "string",
      "enum": [
        "character",
        "location",
        "prop"
      ]
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 120
    },
    "role": {
      "default": "supporting",
      "type": "string",
      "enum": [
        "protagonist",
        "antagonist",
        "supporting",
        "minor"
      ]
    },
    "description": {
      "default": {},
      "type": "object",
      "propertyNames": {
        "type": "string"
      },
      "additionalProperties": {}
    },
    "aliases": {
      "default": [],
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 120
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "projectId",
    "kind",
    "name"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### update_library_item

**改名 / 切换版本 / 回收**

update：改名（角色还可改定位）。switch_version：把另一个版本设为当前（新分镜与生成使用它，已有分镜保持原版本）——敏感。trash / restore：移入或移出回收站（delete 类）。

- **Scopes:** `library:write`
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes
- **Annotations:** readOnly=false, destructive=true, idempotent=true, openWorld=false
- **Approval action keys:** `character.update`, `character.switch_version`, `character.trash`, `character.restore`, `location.*`, `prop.*`
- **Wraps:** `PATCH /api/characters/:id`, `PATCH /api/locations/:id`, `PATCH /api/props/:id`, `DELETE /api/characters/:id`, `POST /api/characters/:id/restore`, `DELETE /api/locations/:id`, `POST /api/locations/:id/restore`, `DELETE /api/props/:id`, `POST /api/props/:id/restore`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "kind": {
      "type": "string",
      "enum": [
        "character",
        "location",
        "prop"
      ]
    },
    "id": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "action": {
      "type": "string",
      "enum": [
        "update",
        "switch_version",
        "trash",
        "restore"
      ]
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 120
    },
    "role": {
      "default": "supporting",
      "type": "string",
      "enum": [
        "protagonist",
        "antagonist",
        "supporting",
        "minor"
      ]
    },
    "currentVersionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "kind",
    "id",
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### manage_library_version

**角色 / 地点 / 道具的版本**

已批准和锁定的版本不可变：要修改就新建一个版本（作为当前版本的草稿副本），编辑草稿后批准。create、edit（只能改草稿）、set_status（批准/锁定/取代，敏感）、delete（删除无人使用的草稿版本，delete 类）。

- **Scopes:** `library:write`
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `<kind>_version.create`, `<kind>_version.create_current`, `<kind>_version.edit`, `<kind>_version.<status>`, `<kind>_version.delete`
- **Wraps:** `POST /api/characters/:id/versions`, `PATCH /api/character-versions/:id`, `POST /api/character-versions/:id/status`, `DELETE /api/character-versions/:id`, `POST /api/locations/:id/versions`, `PATCH /api/location-versions/:id`, `POST /api/location-versions/:id/status`, `POST /api/props/:id/versions`, `PATCH /api/prop-versions/:id`, `POST /api/prop-versions/:id/status`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "kind": {
      "type": "string",
      "enum": [
        "character",
        "location",
        "prop"
      ]
    },
    "action": {
      "type": "string",
      "enum": [
        "create",
        "edit",
        "set_status",
        "delete"
      ]
    },
    "entityId": {
      "description": "For create.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "versionId": {
      "description": "For edit, set_status, delete.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "fromVersionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "makeCurrent": {
      "default": true,
      "type": "boolean"
    },
    "description": {
      "type": "object",
      "propertyNames": {
        "type": "string"
      },
      "additionalProperties": {}
    },
    "immutableTraits": {
      "maxItems": 40,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 200
      }
    },
    "changeNote": {
      "type": "string",
      "maxLength": 500
    },
    "status": {
      "type": "string",
      "enum": [
        "draft",
        "approved",
        "locked",
        "superseded"
      ]
    }
  },
  "required": [
    "kind",
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### manage_character_details

**别名与服装**

add_alias / remove_alias：故事中使用的其他名称。add_outfit / update_outfit / delete_outfit：服装变体。outfit_timeline：该角色按阅读顺序的每次服装变化（只读）。普通写操作；delete_outfit 属 delete 类。

- **Scopes:** `library:read`, `library:write` — per action, see description
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `character.alias`, `character.outfit`, `character.outfit_delete`
- **Wraps:** `POST /api/characters/:id/aliases`, `DELETE /api/character-aliases/:id`, `POST /api/characters/:id/outfits`, `PATCH /api/character-outfits/:id`, `DELETE /api/character-outfits/:id`, `GET /api/characters/:id/outfit-timeline`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "add_alias",
        "remove_alias",
        "add_outfit",
        "update_outfit",
        "delete_outfit",
        "outfit_timeline"
      ]
    },
    "characterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "aliasId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "alias": {
      "type": "string",
      "minLength": 1,
      "maxLength": 120
    },
    "outfitId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "outfit": {
      "description": "add_outfit needs name; update_outfit changes only the fields sent.",
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        },
        "description": {
          "type": "string",
          "maxLength": 2000
        },
        "isDefault": {
          "type": "boolean"
        },
        "characterVersionId": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        }
      }
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### migrate_character_panels

**把分镜迁移到另一个角色版本**

明确把分镜（全部或 panelIds）从一个版本移到另一个版本，让它们下次生成时按新外观绘制。目标版本没有已批准参考图且未指定 force=true 时拒绝（分镜将失去身份锚定）。敏感：可能需要批准。不会重新生成。

- **Scopes:** `library:write`, `panels:write`
- **Sensitivity:** sensitive-write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes
- **Annotations:** readOnly=false, destructive=true, idempotent=true, openWorld=false
- **Approval action keys:** `character_version.migrate_panels`
- **Wraps:** `POST /api/characters/:id/migrate-panels`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "fromVersionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "toVersionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "panelIds": {
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      }
    },
    "force": {
      "default": false,
      "type": "boolean"
    },
    "characterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "fromVersionId",
    "toVersionId",
    "characterId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### manage_references

**参考图**

generate：为角色/地点/道具版本或项目风格排队生成参考图（肖像、全身、多角度等；角色可选服装；地点可选某个状态的参考图）。消耗图像额度（可能需要批准）；异步返回任务。set_status：批准 / 锁定 / 取消批准（批准使其成为分镜生成时的身份参考；敏感）。make_primary：设为主参考（敏感）。trash：移到回收站（delete 类）。上传自己的参考图需在应用界面完成。

- **Scopes:** `library:write`, `generations:run` — per action, see description
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `reference.generate`, `reference.<status>`, `reference.primary`, `reference.trash`
- **Wraps:** `POST /api/character-versions/:id/references/generate`, `POST /api/location-versions/:id/references/generate`, `POST /api/prop-versions/:id/references/generate`, `POST /api/project-styles/:id/references/generate`, `POST /api/references/:id/status`, `POST /api/references/:id/primary`, `DELETE /api/references/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "generate",
        "set_status",
        "make_primary",
        "trash"
      ]
    },
    "subject": {
      "description": "For generate.",
      "type": "string",
      "enum": [
        "character",
        "location",
        "prop",
        "style"
      ]
    },
    "versionId": {
      "description": "For generate: the version (or project style) id.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "referenceId": {
      "description": "For set_status, make_primary, trash.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "generate": {
      "type": "object",
      "properties": {
        "kind": {
          "default": "full_body",
          "type": "string",
          "enum": [
            "portrait",
            "full_body",
            "multi_angle",
            "expression_sheet",
            "outfit",
            "location",
            "location_panorama",
            "location_sheet",
            "prop",
            "prop_multi_angle",
            "style"
          ]
        },
        "extraInstruction": {
          "type": "string",
          "maxLength": 2000
        },
        "outfitId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "locationStateId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        }
      }
    },
    "status": {
      "type": "string",
      "enum": [
        "draft",
        "approved",
        "locked",
        "superseded"
      ]
    },
    "ai": {
      "type": "object",
      "properties": {
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### project_style

**项目风格**

get：项目风格历史与参考图。set：按预设键和/或自定义描述创建新风格版本并设为当前，之后所有生成都用它（敏感）。make_current：切换回较早的风格版本（敏感）。

- **Scopes:** `library:read`, `library:write` — per action, see description
- **Sensitivity:** sensitive-write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `style.set`, `style.make_current`
- **Wraps:** `GET /api/projects/:projectId/style`, `POST /api/projects/:projectId/style`, `POST /api/project-styles/:id/make-current`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "description": "For get and set.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "action": {
      "type": "string",
      "enum": [
        "get",
        "set",
        "make_current"
      ]
    },
    "style": {
      "type": "object",
      "properties": {
        "stylePresetKey": {
          "anyOf": [
            {
              "type": "string",
              "maxLength": 64
            },
            {
              "type": "null"
            }
          ]
        },
        "customDescription": {
          "default": "",
          "type": "string",
          "maxLength": 4000
        },
        "customDefinition": {
          "type": "object",
          "properties": {
            "summary": {
              "default": "",
              "type": "string"
            },
            "lineTreatment": {
              "default": "",
              "type": "string"
            },
            "colorPolicy": {
              "default": "",
              "type": "string"
            },
            "shading": {
              "default": "",
              "type": "string"
            },
            "detailLevel": {
              "default": "",
              "type": "string"
            },
            "faceRendering": {
              "default": "",
              "type": "string"
            },
            "backgroundRendering": {
              "default": "",
              "type": "string"
            },
            "motionEffects": {
              "default": "",
              "type": "string"
            },
            "contrast": {
              "default": "",
              "type": "string"
            },
            "screenTones": {
              "default": "",
              "type": "string"
            },
            "lighting": {
              "default": "",
              "type": "string"
            },
            "exclusions": {
              "default": [],
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "photoreal": {
              "type": "boolean"
            }
          }
        }
      },
      "required": [
        "stylePresetKey"
      ]
    },
    "styleId": {
      "description": "For make_current.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### manage_location_states

**管理地点状态**

地点在故事时间中的状态（“被毁”“被雪封”“夜晚”）：列出、新增、编辑或删除。状态有名称、与设计不同之处、用于匹配场景时间与天气的关键词，和/或章节范围。场景按手工指定、关键词匹配或章节范围选择状态；其分镜按状态描述和状态自己的参考图绘制。非异步。

- **Scopes:** `library:write` — per action, see description
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `location.state.create`, `location.state.update`, `location.state.delete`
- **Wraps:** `GET /api/locations/:id/states`, `POST /api/locations/:id/states`, `PATCH /api/location-states/:id`, `DELETE /api/location-states/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "list",
        "add",
        "edit",
        "delete"
      ]
    },
    "locationId": {
      "description": "For list and add.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "id": {
      "description": "The state, for edit and delete.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "state": {
      "description": "For add (name required) and edit.",
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        },
        "description": {
          "type": "string",
          "maxLength": 2000
        },
        "keywords": {
          "maxItems": 20,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 60
          }
        },
        "fromChapterId": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        },
        "untilChapterId": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        }
      }
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### manage_reference_board

**参考板**

项目的参考板：收集用于氛围与观感的图片。list、add（把项目中已有的图片放上参考板）、note、remove、use（把图片应用到角色/服装/地点/道具/风格，生成待批准的草稿参考图；或作为某分镜的构图参考）。描述参考板图片的某个方面请用 describe 工具。

- **Scopes:** `library:write` — per action, see description
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `board.add`, `board.update`, `board.remove`, `board.use`
- **Wraps:** `GET /api/projects/:projectId/board`, `POST /api/projects/:projectId/board`, `PATCH /api/board-items/:id`, `DELETE /api/board-items/:id`, `POST /api/board-items/:id/use`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "list",
        "add",
        "note",
        "remove",
        "use"
      ]
    },
    "projectId": {
      "description": "For list and add.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "id": {
      "description": "The board item, for note, remove and use.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "assetId": {
      "description": "For add: an image of the project.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "note": {
      "type": "string",
      "maxLength": 1000
    },
    "use": {
      "description": "For use: where it goes.",
      "oneOf": [
        {
          "type": "object",
          "properties": {
            "target": {
              "type": "string",
              "const": "character"
            },
            "versionId": {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            }
          },
          "required": [
            "target",
            "versionId"
          ]
        },
        {
          "type": "object",
          "properties": {
            "target": {
              "type": "string",
              "const": "outfit"
            },
            "versionId": {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            "outfitId": {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            }
          },
          "required": [
            "target",
            "versionId",
            "outfitId"
          ]
        },
        {
          "type": "object",
          "properties": {
            "target": {
              "type": "string",
              "const": "location"
            },
            "versionId": {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            "locationStateId": {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            }
          },
          "required": [
            "target",
            "versionId"
          ]
        },
        {
          "type": "object",
          "properties": {
            "target": {
              "type": "string",
              "const": "prop"
            },
            "versionId": {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            }
          },
          "required": [
            "target",
            "versionId"
          ]
        },
        {
          "type": "object",
          "properties": {
            "target": {
              "type": "string",
              "const": "style"
            },
            "styleId": {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            }
          },
          "required": [
            "target",
            "styleId"
          ]
        },
        {
          "type": "object",
          "properties": {
            "target": {
              "type": "string",
              "const": "guide"
            },
            "panelId": {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            "strength": {
              "default": "loose",
              "type": "string",
              "enum": [
                "loose",
                "strict"
              ]
            }
          },
          "required": [
            "target",
            "panelId"
          ]
        }
      ]
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### list_chapters

**列出章节**

项目章节按顺序列出，含场景/页面/分镜数、有图分镜数、旁白覆盖率以及是否已有规划。只读。逐章推进：get_chapter，然后 run_chapter_plan。

- **Scopes:** `chapters:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/chapters`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "chapters": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    }
  },
  "required": [
    "chapters"
  ]
}
```

</details>

### translate_lettering

**翻译文字**

一章的对话气泡和页内字幕在另一种语言中的版本，用于同一画面的翻译版。get、translate（文本任务，异步；手动模式索取 LetteringTranslation 答案；服务商运行消耗额度）、edit（手改，空文本表示删除）。导出与页面渲染接受 `language` 选择版本。

- **Scopes:** `chapters:read` — per action, see description
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `lettering.translate`, `lettering.edit`
- **Wraps:** `GET /api/chapters/:id/lettering`, `PUT /api/chapters/:id/lettering`, `POST /api/chapters/:id/lettering/translate`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "get",
        "translate",
        "edit"
      ]
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "language": {
      "type": "string",
      "minLength": 2,
      "maxLength": 16,
      "description": "The edition's language code, e.g. es, ja."
    },
    "lines": {
      "maxItems": 1000,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "sourceType": {
            "type": "string",
            "enum": [
              "dialogue",
              "caption"
            ]
          },
          "sourceId": {
            "type": "string",
            "format": "uuid",
            "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
          },
          "text": {
            "type": "string",
            "maxLength": 1000
          }
        },
        "required": [
          "sourceType",
          "sourceId",
          "text"
        ]
      }
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "batch": {
      "type": "boolean"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "action",
    "chapterId",
    "language"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_chapter_source

**获取章节来源追溯**

章节的分镜、场景和旁白行来自文本的哪里：规划所读文本、每个分镜和场景的字符区间、旁白行按分镜的归属，以及该章在最新故事修订中的位置。规划后又改过文本的分镜标记为 `changed` 并给出 `was`。不使用 AI。只读。

- **Scopes:** `chapters:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/chapters/:id/source`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "chapterId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "text": {
      "type": "string"
    },
    "panels": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    },
    "changed": {
      "type": "number"
    }
  },
  "required": [
    "text",
    "panels",
    "changed"
  ],
  "additionalProperties": {}
}
```

</details>

### get_chapter

**获取章节**

一章：记忆（摘要、开闭状态、连续性）、场景及节拍、页面及分镜数。除非 includeSource=true，来源摘录截断到 2000 字符。分镜用 list_chapter_panels（分页）与 get_page / get_panel。只读。

- **Scopes:** `chapters:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/chapters/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "includeSource": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "chapterId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "chapter": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    },
    "scenes": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    },
    "pages": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    }
  },
  "required": [
    "chapter",
    "scenes",
    "pages"
  ],
  "additionalProperties": {}
}
```

</details>

### manage_chapter

**创建 / 编辑 / 删除章节**

create：向项目添加章节（标题、摘要、来源摘录）。update：编辑字段与章节记忆、重排、设置 planStatus 或 publishAt（发布到系列阅读页的时间）。delete：删除章节及其页面与分镜（已生成图片保留在素材库）——delete 类，可能需要批准。

- **Scopes:** `chapters:write`
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `chapter.create`, `chapter.update`, `chapter.publish`, `chapter.delete`
- **Wraps:** `POST /api/projects/:projectId/chapters`, `PATCH /api/chapters/:id`, `DELETE /api/chapters/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "create",
        "update",
        "delete"
      ]
    },
    "projectId": {
      "description": "For create.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "chapterId": {
      "description": "For update and delete.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "fields": {
      "description": "create: title (required), summary, sourceExcerpt. update: any.",
      "type": "object",
      "properties": {
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "summary": {
          "type": "string",
          "maxLength": 10000
        },
        "sourceExcerpt": {
          "type": "string",
          "maxLength": 500000
        },
        "openingState": {
          "type": "string",
          "maxLength": 10000
        },
        "closingState": {
          "type": "string",
          "maxLength": 10000
        },
        "characterStateChanges": {
          "maxItems": 100,
          "type": "array",
          "items": {
            "type": "string",
            "maxLength": 1000
          }
        },
        "locationStateChanges": {
          "maxItems": 100,
          "type": "array",
          "items": {
            "type": "string",
            "maxLength": 1000
          }
        },
        "revealedFacts": {
          "maxItems": 100,
          "type": "array",
          "items": {
            "type": "string",
            "maxLength": 1000
          }
        },
        "order": {
          "type": "integer",
          "minimum": 1,
          "maximum": 9007199254740991
        },
        "planStatus": {
          "type": "string",
          "enum": [
            "draft",
            "approved",
            "locked",
            "superseded"
          ]
        },
        "publishAt": {
          "anyOf": [
            {
              "type": "string",
              "format": "date-time",
              "pattern": "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"
            },
            {
              "type": "null"
            }
          ]
        }
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### run_chapter_plan

**规划章节**

排队把一章规划成场景、页面与分镜（影片项目为镜头；竖向条漫每页一个分镜）。异步：返回任务，轮询 get_job。ai.manual=true 时依次提问：先是 ChapterOutline，然后每个场景一个 ScenePages，直到完成。已有页面的章节需要 replace=true（敏感）。一次只能有一个规划。

- **Scopes:** `chapters:write`, `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `chapter.plan`, `chapter.replan`
- **Wraps:** `POST /api/chapters/:id/plan`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "replace": {
      "default": false,
      "type": "boolean"
    },
    "targetPages": {
      "type": "integer",
      "minimum": 1,
      "maximum": 60
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "batch": {
      "type": "boolean"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "chapterId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "job": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "job"
  ]
}
```

</details>

### manage_scene

**创建 / 编辑场景**

create：向章节添加场景。update：编辑字段、地点、角色与连续性状态。replace_beats：替换场景节拍。delete：删除场景（页面保留但不再归属；delete 类，可能需要批准）。

- **Scopes:** `chapters:write`
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `scene.create`, `scene.update`, `scene.beats`, `scene.delete`
- **Wraps:** `POST /api/chapters/:id/scenes`, `PATCH /api/scenes/:id`, `PUT /api/scenes/:id/beats`, `DELETE /api/scenes/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "create",
        "update",
        "replace_beats",
        "delete"
      ]
    },
    "chapterId": {
      "description": "For create.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "sceneId": {
      "description": "For update and replace_beats.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "fields": {
      "description": "create needs title.",
      "type": "object",
      "properties": {
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "summary": {
          "type": "string",
          "maxLength": 10000
        },
        "locationId": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        },
        "locationStateId": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        },
        "time": {
          "type": "string",
          "maxLength": 200
        },
        "weather": {
          "type": "string",
          "maxLength": 200
        },
        "characterIds": {
          "maxItems": 50,
          "type": "array",
          "items": {
            "type": "string",
            "format": "uuid",
            "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
          }
        },
        "purpose": {
          "type": "string",
          "maxLength": 2000
        },
        "opening": {
          "type": "string",
          "maxLength": 2000
        },
        "progression": {
          "type": "string",
          "maxLength": 2000
        },
        "climax": {
          "type": "string",
          "maxLength": 2000
        },
        "ending": {
          "type": "string",
          "maxLength": 2000
        },
        "continuityNotes": {
          "maxItems": 100,
          "type": "array",
          "items": {
            "type": "string",
            "maxLength": 500
          }
        },
        "initialState": {
          "type": "object",
          "propertyNames": {
            "type": "string"
          },
          "additionalProperties": {
            "type": "string",
            "maxLength": 500
          }
        },
        "finalState": {
          "type": "object",
          "propertyNames": {
            "type": "string"
          },
          "additionalProperties": {
            "type": "string",
            "maxLength": 500
          }
        },
        "continuityDeltas": {
          "maxItems": 100,
          "type": "array",
          "items": {
            "type": "string",
            "maxLength": 500
          }
        }
      }
    },
    "beats": {
      "maxItems": 200,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 1000
      }
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### list_chapter_panels

**列出章节分镜**

一章的分镜按阅读顺序给出紧凑摘要（页面、镜头、机位、节拍、角色与地点版本 id、状态、批准、是否有图、复查标记）。分页（默认 25，最大 100）。详情用 get_panel。只读。

- **Scopes:** `panels:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/chapters/:id/panels`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "limit": {
      "default": 25,
      "description": "Page size (max 100).",
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    },
    "offset": {
      "default": 0,
      "description": "Items to skip.",
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    }
  },
  "required": [
    "chapterId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "items": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    },
    "total": {
      "type": "number"
    },
    "nextOffset": {
      "type": [
        "number",
        "null"
      ]
    }
  },
  "required": [
    "items",
    "total",
    "nextOffset"
  ],
  "additionalProperties": {}
}
```

</details>

### get_page

**获取页面**

一页的编辑器文档：各分镜及其当前 spec、对话气泡、音效和页内旁白框，以及章节和相邻页面。只读。

- **Scopes:** `chapters:read`, `panels:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/pages/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "pageId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "pageId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### manage_page

**编辑页面**

create、update、set_layout（内置模板键或 custom:<id>）、add_panel、reorder_panels、update_document（一次性原子写入移动/缩放/重排与气泡/音效/字幕几何，敏感）、delete（delete 类）。

- **Scopes:** `chapters:write`, `panels:write` — per action, see description
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `page.create`, `page.update`, `page.layout`, `panel.create`, `page.reorder`, `page.document`, `page.delete`
- **Wraps:** `POST /api/chapters/:id/pages`, `PATCH /api/pages/:id`, `POST /api/pages/:id/layout`, `POST /api/pages/:id/panels`, `POST /api/pages/:id/reorder-panels`, `PATCH /api/pages/:id/document`, `DELETE /api/pages/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "create",
        "update",
        "set_layout",
        "add_panel",
        "reorder_panels",
        "update_document",
        "delete"
      ]
    },
    "chapterId": {
      "description": "For create.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "pageId": {
      "description": "For every other action.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "create": {
      "type": "object",
      "properties": {
        "layoutTemplate": {
          "default": "four-grid",
          "type": "string",
          "maxLength": 64
        },
        "sceneId": {
          "default": null,
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        },
        "afterPageId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        }
      }
    },
    "update": {
      "type": "object",
      "properties": {
        "purpose": {
          "type": "string",
          "maxLength": 2000
        },
        "pacing": {
          "type": "string",
          "maxLength": 500
        },
        "visualEmphasis": {
          "type": "string",
          "maxLength": 2000
        },
        "pageTurnHook": {
          "type": "string",
          "maxLength": 2000
        },
        "width": {
          "type": "integer",
          "minimum": 256,
          "maximum": 8000
        },
        "height": {
          "type": "integer",
          "minimum": 256,
          "maximum": 20000
        },
        "readingDirection": {
          "anyOf": [
            {
              "type": "string",
              "enum": [
                "ltr",
                "rtl",
                "vertical"
              ]
            },
            {
              "type": "null"
            }
          ]
        },
        "status": {
          "type": "string",
          "enum": [
            "draft",
            "approved",
            "locked",
            "superseded"
          ]
        },
        "sceneId": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        },
        "order": {
          "type": "integer",
          "minimum": 1,
          "maximum": 9007199254740991
        },
        "edge": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "style": {
                  "default": "straight",
                  "type": "string",
                  "enum": [
                    "straight",
                    "wavy",
                    "torn",
                    "rough",
                    "brush",
                    "burnt"
                  ]
                },
                "size": {
                  "default": 0.5,
                  "type": "number",
                  "minimum": 0,
                  "maximum": 1
                }
              }
            },
            {
              "type": "null"
            }
          ]
        }
      }
    },
    "layoutTemplate": {
      "type": "string",
      "maxLength": 64
    },
    "addPanel": {
      "type": "object",
      "properties": {
        "frame": {
          "type": "object",
          "properties": {
            "x": {
              "type": "number",
              "minimum": 0,
              "maximum": 1
            },
            "y": {
              "type": "number",
              "minimum": 0,
              "maximum": 1
            },
            "width": {
              "type": "number",
              "exclusiveMinimum": 0,
              "maximum": 1
            },
            "height": {
              "type": "number",
              "exclusiveMinimum": 0,
              "maximum": 1
            },
            "points": {
              "minItems": 3,
              "maxItems": 24,
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "x": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 1
                  },
                  "y": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 1
                  }
                },
                "required": [
                  "x",
                  "y"
                ]
              }
            },
            "edge": {
              "type": "object",
              "properties": {
                "style": {
                  "default": "straight",
                  "type": "string",
                  "enum": [
                    "straight",
                    "wavy",
                    "torn",
                    "rough",
                    "brush",
                    "burnt"
                  ]
                },
                "size": {
                  "default": 0.5,
                  "type": "number",
                  "minimum": 0,
                  "maximum": 1
                }
              }
            }
          },
          "required": [
            "x",
            "y",
            "width",
            "height"
          ]
        },
        "duplicateOf": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        }
      }
    },
    "panelIds": {
      "description": "For reorder_panels: every panel id, in reading order.",
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      }
    },
    "document": {
      "type": "object",
      "properties": {
        "panels": {
          "default": [],
          "maxItems": 50,
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string",
                "format": "uuid",
                "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
              },
              "frame": {
                "type": "object",
                "properties": {
                  "x": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 1
                  },
                  "y": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 1
                  },
                  "width": {
                    "type": "number",
                    "exclusiveMinimum": 0,
                    "maximum": 1
                  },
                  "height": {
                    "type": "number",
                    "exclusiveMinimum": 0,
                    "maximum": 1
                  },
                  "points": {
                    "minItems": 3,
                    "maxItems": 24,
                    "type": "array",
                    "items": {
                      "type": "object",
                      "properties": {
                        "x": {
                          "type": "number",
                          "minimum": 0,
                          "maximum": 1
                        },
                        "y": {
                          "type": "number",
                          "minimum": 0,
                          "maximum": 1
                        }
                      },
                      "required": [
                        "x",
                        "y"
                      ]
                    }
                  },
                  "edge": {
                    "type": "object",
                    "properties": {
                      "style": {
                        "default": "straight",
                        "type": "string",
                        "enum": [
                          "straight",
                          "wavy",
                          "torn",
                          "rough",
                          "brush",
                          "burnt"
                        ]
                      },
                      "size": {
                        "default": 0.5,
                        "type": "number",
                        "minimum": 0,
                        "maximum": 1
                      }
                    }
                  }
                },
                "required": [
                  "x",
                  "y",
                  "width",
                  "height"
                ]
              },
              "imageTransform": {
                "type": "object",
                "properties": {
                  "focalX": {
                    "default": 0.5,
                    "type": "number",
                    "minimum": 0,
                    "maximum": 1
                  },
                  "focalY": {
                    "default": 0.5,
                    "type": "number",
                    "minimum": 0,
                    "maximum": 1
                  },
                  "scale": {
                    "default": 1,
                    "type": "number",
                    "minimum": 1,
                    "maximum": 8
                  }
                }
              },
              "order": {
                "type": "integer",
                "minimum": 1,
                "maximum": 9007199254740991
              }
            },
            "required": [
              "id"
            ]
          }
        },
        "dialogue": {
          "default": [],
          "maxItems": 200,
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string",
                "format": "uuid",
                "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
              },
              "bubble": {
                "type": "object",
                "properties": {
                  "type": {
                    "default": "normal",
                    "type": "string",
                    "enum": [
                      "normal",
                      "thought",
                      "shout",
                      "whisper",
                      "narration",
                      "system"
                    ]
                  },
                  "font": {
                    "default": "Comic Neue",
                    "type": "string"
                  },
                  "fontSize": {
                    "default": 28,
                    "type": "number",
                    "minimum": 4,
                    "maximum": 200
                  },
                  "lineHeight": {
                    "default": 1.2,
                    "type": "number",
                    "minimum": 0.8,
                    "maximum": 3
                  },
                  "align": {
                    "default": "center",
                    "type": "string",
                    "enum": [
                      "left",
                      "center",
                      "right"
                    ]
                  },
                  "padding": {
                    "default": 18,
                    "type": "number",
                    "minimum": 0,
                    "maximum": 200
                  },
                  "background": {
                    "default": "#ffffff",
                    "type": "string"
                  },
                  "textColor": {
                    "default": "#111111",
                    "type": "string"
                  },
                  "borderColor": {
                    "default": "#111111",
                    "type": "string"
                  },
                  "borderWidth": {
                    "default": 3,
                    "type": "number",
                    "minimum": 0,
                    "maximum": 20
                  },
                  "tail": {
                    "default": true,
                    "type": "boolean"
                  },
                  "tailTarget": {
                    "type": "object",
                    "properties": {
                      "x": {
                        "type": "number",
                        "minimum": 0,
                        "maximum": 1
                      },
                      "y": {
                        "type": "number",
                        "minimum": 0,
                        "maximum": 1
                      }
                    },
                    "required": [
                      "x",
                      "y"
                    ]
                  },
                  "rotation": {
                    "default": 0,
                    "type": "number",
                    "minimum": -180,
                    "maximum": 180
                  },
                  "x": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 1
                  },
                  "y": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 1
                  },
                  "width": {
                    "type": "number",
                    "exclusiveMinimum": 0,
                    "maximum": 1
                  },
                  "height": {
                    "type": "number",
                    "exclusiveMinimum": 0,
                    "maximum": 1
                  },
                  "zIndex": {
                    "default": 10,
                    "type": "integer",
                    "minimum": -9007199254740991,
                    "maximum": 9007199254740991
                  }
                },
                "required": [
                  "x",
                  "y",
                  "width",
                  "height"
                ]
              },
              "text": {
                "type": "string",
                "maxLength": 2000
              },
              "panelId": {
                "anyOf": [
                  {
                    "type": "string",
                    "format": "uuid",
                    "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
                  },
                  {
                    "type": "null"
                  }
                ]
              }
            },
            "required": [
              "id"
            ]
          }
        },
        "sfx": {
          "default": [],
          "maxItems": 200,
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string",
                "format": "uuid",
                "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
              },
              "style": {
                "type": "object",
                "properties": {
                  "font": {
                    "default": "DejaVu Sans",
                    "type": "string"
                  },
                  "fontSize": {
                    "default": 72,
                    "type": "number",
                    "minimum": 8,
                    "maximum": 400
                  },
                  "fill": {
                    "default": "#ffdd00",
                    "type": "string"
                  },
                  "stroke": {
                    "default": "#111111",
                    "type": "string"
                  },
                  "strokeWidth": {
                    "default": 6,
                    "type": "number",
                    "minimum": 0,
                    "maximum": 30
                  },
                  "rotation": {
                    "default": -8,
                    "type": "number",
                    "minimum": -180,
                    "maximum": 180
                  },
                  "scale": {
                    "default": 1,
                    "type": "number",
                    "minimum": 0.1,
                    "maximum": 10
                  },
                  "opacity": {
                    "default": 1,
                    "type": "number",
                    "minimum": 0,
                    "maximum": 1
                  },
                  "x": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 1
                  },
                  "y": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 1
                  },
                  "zIndex": {
                    "default": 20,
                    "type": "integer",
                    "minimum": -9007199254740991,
                    "maximum": 9007199254740991
                  }
                },
                "required": [
                  "x",
                  "y"
                ]
              },
              "text": {
                "type": "string",
                "maxLength": 100
              }
            },
            "required": [
              "id"
            ]
          }
        },
        "narration": {
          "default": [],
          "maxItems": 200,
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string",
                "format": "uuid",
                "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
              },
              "box": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "default": "normal",
                        "type": "string",
                        "enum": [
                          "normal",
                          "thought",
                          "shout",
                          "whisper",
                          "narration",
                          "system"
                        ]
                      },
                      "font": {
                        "default": "Comic Neue",
                        "type": "string"
                      },
                      "fontSize": {
                        "default": 28,
                        "type": "number",
                        "minimum": 4,
                        "maximum": 200
                      },
                      "lineHeight": {
                        "default": 1.2,
                        "type": "number",
                        "minimum": 0.8,
                        "maximum": 3
                      },
                      "align": {
                        "default": "center",
                        "type": "string",
                        "enum": [
                          "left",
                          "center",
                          "right"
                        ]
                      },
                      "padding": {
                        "default": 18,
                        "type": "number",
                        "minimum": 0,
                        "maximum": 200
                      },
                      "background": {
                        "default": "#ffffff",
                        "type": "string"
                      },
                      "textColor": {
                        "default": "#111111",
                        "type": "string"
                      },
                      "borderColor": {
                        "default": "#111111",
                        "type": "string"
                      },
                      "borderWidth": {
                        "default": 3,
                        "type": "number",
                        "minimum": 0,
                        "maximum": 20
                      },
                      "tail": {
                        "default": true,
                        "type": "boolean"
                      },
                      "tailTarget": {
                        "type": "object",
                        "properties": {
                          "x": {
                            "type": "number",
                            "minimum": 0,
                            "maximum": 1
                          },
                          "y": {
                            "type": "number",
                            "minimum": 0,
                            "maximum": 1
                          }
                        },
                        "required": [
                          "x",
                          "y"
                        ]
                      },
                      "rotation": {
                        "default": 0,
                        "type": "number",
                        "minimum": -180,
                        "maximum": 180
                      },
                      "x": {
                        "type": "number",
                        "minimum": 0,
                        "maximum": 1
                      },
                      "y": {
                        "type": "number",
                        "minimum": 0,
                        "maximum": 1
                      },
                      "width": {
                        "type": "number",
                        "exclusiveMinimum": 0,
                        "maximum": 1
                      },
                      "height": {
                        "type": "number",
                        "exclusiveMinimum": 0,
                        "maximum": 1
                      },
                      "zIndex": {
                        "default": 10,
                        "type": "integer",
                        "minimum": -9007199254740991,
                        "maximum": 9007199254740991
                      }
                    },
                    "required": [
                      "x",
                      "y",
                      "width",
                      "height"
                    ]
                  },
                  {
                    "type": "null"
                  }
                ]
              },
              "text": {
                "type": "string",
                "maxLength": 5000
              }
            },
            "required": [
              "id"
            ]
          }
        }
      }
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### manage_lettering

**文字排版**

应用排版：由 OpenManga 在画面上绘制文字（不调用图像模型，不花钱）。letter_from_plan、add_dialogue / update_dialogue、add_sfx、apply_defaults、clear（删除页/章/项目的排版，旁白行与音频保留）。跨大量分镜的章级或项目级改动属敏感操作。

- **Scopes:** `panels:write`
- **Sensitivity:** sensitive-write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `lettering.from_plan`, `lettering.edit`, `lettering.apply_defaults`, `lettering.clear`
- **Wraps:** `POST /api/pages/:id/letter-from-plan`, `POST /api/pages/:id/dialogue`, `PATCH /api/dialogue/:id`, `POST /api/pages/:id/sfx`, `POST /api/pages/:id/lettering/apply-defaults`, `POST /api/pages/:id/lettering/clear`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "letter_from_plan",
        "add_dialogue",
        "update_dialogue",
        "add_sfx",
        "apply_defaults",
        "clear"
      ]
    },
    "pageId": {
      "description": "Every action except update_dialogue.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "dialogueId": {
      "description": "For update_dialogue.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "dialogue": {
      "type": "object",
      "properties": {
        "panelId": {
          "default": null,
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        },
        "characterId": {
          "default": null,
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        },
        "text": {
          "type": "string",
          "minLength": 1,
          "maxLength": 2000
        },
        "bubble": {
          "type": "object",
          "properties": {
            "type": {
              "default": "normal",
              "type": "string",
              "enum": [
                "normal",
                "thought",
                "shout",
                "whisper",
                "narration",
                "system"
              ]
            },
            "font": {
              "default": "Comic Neue",
              "type": "string"
            },
            "fontSize": {
              "default": 28,
              "type": "number",
              "minimum": 4,
              "maximum": 200
            },
            "lineHeight": {
              "default": 1.2,
              "type": "number",
              "minimum": 0.8,
              "maximum": 3
            },
            "align": {
              "default": "center",
              "type": "string",
              "enum": [
                "left",
                "center",
                "right"
              ]
            },
            "padding": {
              "default": 18,
              "type": "number",
              "minimum": 0,
              "maximum": 200
            },
            "background": {
              "default": "#ffffff",
              "type": "string"
            },
            "textColor": {
              "default": "#111111",
              "type": "string"
            },
            "borderColor": {
              "default": "#111111",
              "type": "string"
            },
            "borderWidth": {
              "default": 3,
              "type": "number",
              "minimum": 0,
              "maximum": 20
            },
            "tail": {
              "default": true,
              "type": "boolean"
            },
            "tailTarget": {
              "type": "object",
              "properties": {
                "x": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 1
                },
                "y": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 1
                }
              },
              "required": [
                "x",
                "y"
              ]
            },
            "rotation": {
              "default": 0,
              "type": "number",
              "minimum": -180,
              "maximum": 180
            },
            "x": {
              "type": "number",
              "minimum": 0,
              "maximum": 1
            },
            "y": {
              "type": "number",
              "minimum": 0,
              "maximum": 1
            },
            "width": {
              "type": "number",
              "exclusiveMinimum": 0,
              "maximum": 1
            },
            "height": {
              "type": "number",
              "exclusiveMinimum": 0,
              "maximum": 1
            },
            "zIndex": {
              "default": 10,
              "type": "integer",
              "minimum": -9007199254740991,
              "maximum": 9007199254740991
            }
          },
          "required": [
            "x",
            "y",
            "width",
            "height"
          ]
        },
        "type": {
          "default": "normal",
          "type": "string",
          "enum": [
            "normal",
            "thought",
            "shout",
            "whisper",
            "narration",
            "system"
          ]
        }
      },
      "required": [
        "text"
      ]
    },
    "dialogueUpdate": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string",
          "maxLength": 2000
        },
        "bubble": {
          "type": "object",
          "properties": {
            "type": {
              "default": "normal",
              "type": "string",
              "enum": [
                "normal",
                "thought",
                "shout",
                "whisper",
                "narration",
                "system"
              ]
            },
            "font": {
              "default": "Comic Neue",
              "type": "string"
            },
            "fontSize": {
              "default": 28,
              "type": "number",
              "minimum": 4,
              "maximum": 200
            },
            "lineHeight": {
              "default": 1.2,
              "type": "number",
              "minimum": 0.8,
              "maximum": 3
            },
            "align": {
              "default": "center",
              "type": "string",
              "enum": [
                "left",
                "center",
                "right"
              ]
            },
            "padding": {
              "default": 18,
              "type": "number",
              "minimum": 0,
              "maximum": 200
            },
            "background": {
              "default": "#ffffff",
              "type": "string"
            },
            "textColor": {
              "default": "#111111",
              "type": "string"
            },
            "borderColor": {
              "default": "#111111",
              "type": "string"
            },
            "borderWidth": {
              "default": 3,
              "type": "number",
              "minimum": 0,
              "maximum": 20
            },
            "tail": {
              "default": true,
              "type": "boolean"
            },
            "tailTarget": {
              "type": "object",
              "properties": {
                "x": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 1
                },
                "y": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 1
                }
              },
              "required": [
                "x",
                "y"
              ]
            },
            "rotation": {
              "default": 0,
              "type": "number",
              "minimum": -180,
              "maximum": 180
            },
            "x": {
              "type": "number",
              "minimum": 0,
              "maximum": 1
            },
            "y": {
              "type": "number",
              "minimum": 0,
              "maximum": 1
            },
            "width": {
              "type": "number",
              "exclusiveMinimum": 0,
              "maximum": 1
            },
            "height": {
              "type": "number",
              "exclusiveMinimum": 0,
              "maximum": 1
            },
            "zIndex": {
              "default": 10,
              "type": "integer",
              "minimum": -9007199254740991,
              "maximum": 9007199254740991
            }
          },
          "required": [
            "x",
            "y",
            "width",
            "height"
          ]
        },
        "characterId": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        },
        "panelId": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        },
        "order": {
          "type": "integer",
          "minimum": -9007199254740991,
          "maximum": 9007199254740991
        }
      }
    },
    "sfx": {
      "type": "object",
      "properties": {
        "panelId": {
          "default": null,
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        },
        "text": {
          "type": "string",
          "minLength": 1,
          "maxLength": 100
        },
        "style": {
          "type": "object",
          "properties": {
            "font": {
              "type": "string"
            },
            "fontSize": {
              "type": "number",
              "minimum": 8,
              "maximum": 400
            },
            "fill": {
              "type": "string"
            },
            "stroke": {
              "type": "string"
            },
            "strokeWidth": {
              "type": "number",
              "minimum": 0,
              "maximum": 30
            },
            "rotation": {
              "type": "number",
              "minimum": -180,
              "maximum": 180
            },
            "scale": {
              "type": "number",
              "minimum": 0.1,
              "maximum": 10
            },
            "opacity": {
              "type": "number",
              "minimum": 0,
              "maximum": 1
            },
            "x": {
              "type": "number",
              "minimum": 0,
              "maximum": 1
            },
            "y": {
              "type": "number",
              "minimum": 0,
              "maximum": 1
            },
            "zIndex": {
              "type": "integer",
              "minimum": -9007199254740991,
              "maximum": 9007199254740991
            }
          }
        }
      },
      "required": [
        "text"
      ]
    },
    "applyDefaults": {
      "type": "object",
      "properties": {
        "scope": {
          "default": "page",
          "type": "string",
          "enum": [
            "page",
            "chapter",
            "project"
          ]
        },
        "types": {
          "minItems": 1,
          "type": "array",
          "items": {
            "type": "string",
            "enum": [
              "normal",
              "thought",
              "shout",
              "whisper",
              "narration",
              "system",
              "sfx"
            ]
          }
        },
        "restyle": {
          "default": true,
          "type": "boolean"
        },
        "fit": {
          "default": true,
          "type": "boolean"
        }
      }
    },
    "scope": {
      "default": "page",
      "description": "For clear.",
      "type": "string",
      "enum": [
        "page",
        "chapter",
        "project"
      ]
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_panel

**获取分镜**

一个分镜：字段（镜头、机位、节拍、角色/地点/道具版本、提示词覆盖、批准）、当前 PanelSpec（含历史）、画面版本、最近任务和角色名。只读。

- **Scopes:** `panels:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/panels/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "panelId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "includeSpecHistory": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "panelId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### update_panel

**更新分镜**

编辑分镜：镜头、机位、节拍、角色/地点/道具版本、提示词覆盖、画面、场景、批准状态、视频设置（`video`：运动、切点淡出、禁用、holdMs、影片片段、片段提示词、片段音频、ON SCREEN 文字）、漫画效果、构图参考（`guide`）、alt 文本，以及保存新的 PanelSpec 版本（`spec`）。锁定的分镜只读。把 approvalStatus 设为 approved/locked 属敏感操作。不生成画面；用 generate_panel。

- **Scopes:** `panels:write`
- **Sensitivity:** sensitive-write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes
- **Annotations:** readOnly=false, destructive=true, idempotent=true, openWorld=false
- **Approval action keys:** `panel.update`, `panel.approve`
- **Wraps:** `PATCH /api/panels/:id`, `PUT /api/panels/:id/spec`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "frame": {
      "type": "object",
      "properties": {
        "x": {
          "type": "number",
          "minimum": 0,
          "maximum": 1
        },
        "y": {
          "type": "number",
          "minimum": 0,
          "maximum": 1
        },
        "width": {
          "type": "number",
          "exclusiveMinimum": 0,
          "maximum": 1
        },
        "height": {
          "type": "number",
          "exclusiveMinimum": 0,
          "maximum": 1
        },
        "points": {
          "minItems": 3,
          "maxItems": 24,
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "x": {
                "type": "number",
                "minimum": 0,
                "maximum": 1
              },
              "y": {
                "type": "number",
                "minimum": 0,
                "maximum": 1
              }
            },
            "required": [
              "x",
              "y"
            ]
          }
        },
        "edge": {
          "type": "object",
          "properties": {
            "style": {
              "default": "straight",
              "type": "string",
              "enum": [
                "straight",
                "wavy",
                "torn",
                "rough",
                "brush",
                "burnt"
              ]
            },
            "size": {
              "default": 0.5,
              "type": "number",
              "minimum": 0,
              "maximum": 1
            }
          }
        }
      },
      "required": [
        "x",
        "y",
        "width",
        "height"
      ]
    },
    "effects": {
      "anyOf": [
        {
          "maxItems": 6,
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "enum": [
                  "speed",
                  "focus",
                  "impact",
                  "tone",
                  "rain",
                  "snow",
                  "dust",
                  "glow",
                  "flashback"
                ]
              },
              "x": {
                "default": 0.5,
                "type": "number",
                "minimum": 0,
                "maximum": 1
              },
              "y": {
                "default": 0.5,
                "type": "number",
                "minimum": 0,
                "maximum": 1
              },
              "angle": {
                "default": 0,
                "type": "number",
                "minimum": -360,
                "maximum": 360
              },
              "density": {
                "default": 0.5,
                "type": "number",
                "minimum": 0,
                "maximum": 1
              },
              "strength": {
                "default": 0.8,
                "type": "number",
                "minimum": 0,
                "maximum": 1
              },
              "size": {
                "default": 0.35,
                "type": "number",
                "minimum": 0.05,
                "maximum": 1
              },
              "color": {
                "default": "#000000",
                "type": "string",
                "pattern": "^#[0-9a-fA-F]{6}$"
              }
            },
            "required": [
              "type"
            ]
          }
        },
        {
          "type": "null"
        }
      ]
    },
    "imageTransform": {
      "type": "object",
      "properties": {
        "focalX": {
          "default": 0.5,
          "type": "number",
          "minimum": 0,
          "maximum": 1
        },
        "focalY": {
          "default": 0.5,
          "type": "number",
          "minimum": 0,
          "maximum": 1
        },
        "scale": {
          "default": 1,
          "type": "number",
          "minimum": 1,
          "maximum": 8
        }
      }
    },
    "shotType": {
      "type": "string",
      "enum": [
        "extreme-wide",
        "wide",
        "full",
        "medium",
        "medium-close",
        "close",
        "extreme-close",
        "insert"
      ]
    },
    "cameraAngle": {
      "anyOf": [
        {
          "type": "string",
          "enum": [
            "eye-level",
            "low",
            "high",
            "birds-eye",
            "worms-eye",
            "over-shoulder",
            "dutch",
            "pov"
          ]
        },
        {
          "type": "null"
        }
      ]
    },
    "storyBeat": {
      "type": "string",
      "maxLength": 2000
    },
    "locationVersionId": {
      "anyOf": [
        {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        {
          "type": "null"
        }
      ]
    },
    "characterVersionIds": {
      "maxItems": 12,
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      }
    },
    "propVersionIds": {
      "maxItems": 12,
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      }
    },
    "promptOverride": {
      "anyOf": [
        {
          "type": "string",
          "maxLength": 32000
        },
        {
          "type": "null"
        }
      ]
    },
    "seam": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "default": "gap",
              "type": "string",
              "enum": [
                "gap",
                "butt",
                "bleed",
                "dissolve",
                "fade"
              ]
            },
            "size": {
              "type": "integer",
              "minimum": 0,
              "maximum": 2000
            },
            "color": {
              "type": "string",
              "pattern": "^#[0-9a-fA-F]{6}$"
            }
          }
        },
        {
          "type": "null"
        }
      ]
    },
    "video": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "motion": {
              "type": "string",
              "enum": [
                "auto",
                "static",
                "pan-left",
                "pan-right",
                "pan-up",
                "pan-down",
                "push-in",
                "pull-out"
              ]
            },
            "fade": {
              "type": "string",
              "enum": [
                "auto",
                "on",
                "off"
              ]
            },
            "disabled": {
              "type": "boolean"
            },
            "holdMs": {
              "anyOf": [
                {
                  "type": "integer",
                  "minimum": 500,
                  "maximum": 60000
                },
                {
                  "type": "null"
                }
              ]
            },
            "clipAssetId": {
              "anyOf": [
                {
                  "type": "string",
                  "format": "uuid",
                  "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
                },
                {
                  "type": "null"
                }
              ]
            },
            "clipPrompt": {
              "anyOf": [
                {
                  "type": "string",
                  "maxLength": 1500
                },
                {
                  "type": "null"
                }
              ]
            },
            "clipAudio": {
              "type": "string",
              "enum": [
                "mute",
                "mix"
              ]
            },
            "onScreenText": {
              "anyOf": [
                {
                  "type": "object",
                  "properties": {
                    "text": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 200
                    },
                    "position": {
                      "default": "bottom",
                      "type": "string",
                      "enum": [
                        "top",
                        "center",
                        "bottom"
                      ]
                    },
                    "style": {
                      "default": "caption",
                      "type": "string",
                      "enum": [
                        "headline",
                        "caption",
                        "cta"
                      ]
                    }
                  },
                  "required": [
                    "text"
                  ]
                },
                {
                  "type": "null"
                }
              ]
            }
          }
        },
        {
          "type": "null"
        }
      ]
    },
    "guide": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "assetId": {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            "strength": {
              "default": "loose",
              "type": "string",
              "enum": [
                "loose",
                "strict"
              ]
            },
            "pose": {
              "default": "",
              "type": "string",
              "maxLength": 800
            }
          },
          "required": [
            "assetId"
          ]
        },
        {
          "type": "null"
        }
      ]
    },
    "promptDraft": {
      "type": "null"
    },
    "approvalStatus": {
      "type": "string",
      "enum": [
        "draft",
        "approved",
        "locked",
        "superseded"
      ]
    },
    "sceneId": {
      "anyOf": [
        {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        {
          "type": "null"
        }
      ]
    },
    "altText": {
      "anyOf": [
        {
          "type": "string",
          "maxLength": 2000
        },
        {
          "type": "null"
        }
      ]
    },
    "panelId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "spec": {
      "description": "A complete PanelSpec to save as a new spec version.",
      "type": "object",
      "propertyNames": {
        "type": "string"
      },
      "additionalProperties": {}
    }
  },
  "required": [
    "panelId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### manage_panel_outfits

**分镜服装**

get：每个角色在此分镜中穿什么、在哪里决定、还能穿什么。set：从此分镜起（跨越章节，直到下次变化）或仅此分镜更换服装。remove：删除服装变化记录（assignmentId），被覆盖的分镜回退到上一个。

- **Scopes:** `panels:read`, `panels:write` — per action, see description
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes
- **Annotations:** readOnly=false, destructive=false, idempotent=true, openWorld=false
- **Approval action keys:** `panel.outfit`
- **Wraps:** `GET /api/panels/:id/outfits`, `PUT /api/panels/:id/outfits`, `DELETE /api/outfit-assignments/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "get",
        "set",
        "remove"
      ]
    },
    "panelId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "set": {
      "type": "object",
      "properties": {
        "characterId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "outfitId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "scope": {
          "type": "string",
          "enum": [
            "onward",
            "panel"
          ]
        }
      },
      "required": [
        "characterId",
        "outfitId",
        "scope"
      ]
    },
    "assignmentId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_panel_prompt

**预览分镜提示词**

分镜实际会使用的图像提示词及其参考图计划（发送哪些角色/地点/道具参考、什么尺寸），不生成任何内容。可指定已保存的密钥/模型。只读。

- **Scopes:** `panels:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/panels/:id/prompt-preview`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "panelId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "credentialId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "model": {
      "type": "string",
      "maxLength": 200
    }
  },
  "required": [
    "panelId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### prepare_page_prompts

**准备页面提示词**

排队用文本模型为页面每个分镜准备图像提示词（PanelPromptDraft）。异步：返回任务，轮询 get_job。手动模式通过 get_manual_prompt / submit_manual_answer 索取答案；服务商运行消耗额度。

- **Scopes:** `panels:write`, `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `page.prepare_prompts`
- **Wraps:** `POST /api/pages/:id/prepare-prompts`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "pageId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "batch": {
      "type": "boolean"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "pageId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "job": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "job"
  ]
}
```

</details>

### generate_panel

**生成分镜画面**

为一个分镜排队生成画面。始终创建新的画面版本（旧版本保留），消耗用户的图像额度（可能需要批准）。operation 为 same_prompt 或带指令的变体。立即返回任务，轮询 get_job。多个分镜请用 estimate_bulk_generation + run_bulk_generation。

- **Scopes:** `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `panel.generate`
- **Wraps:** `POST /api/panels/:id/generate`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "operation": {
      "default": "same_prompt",
      "type": "string",
      "enum": [
        "same_prompt",
        "edited_prompt",
        "change_expression",
        "change_pose",
        "change_camera",
        "change_background",
        "change_outfit",
        "remove_object",
        "add_object",
        "reframe"
      ]
    },
    "instruction": {
      "type": "string",
      "maxLength": 2000
    },
    "promptOverride": {
      "type": "string",
      "maxLength": 32000
    },
    "panelId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "ai": {
      "type": "object",
      "properties": {
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "panelId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "job": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "job"
  ]
}
```

</details>

### coverage_sheet

**覆盖图**

一个分镜瞬间的九种机位合成图（3x3），用于挑选取景。generate：排队生成（图像任务，消耗额度，可能需要批准；轮询 get_job）。

- **Scopes:** `generations:run` — per action, see description
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `coverage.generate`, `coverage.use`
- **Wraps:** `POST /api/panels/:id/coverage`, `GET /api/panels/:id/coverage`, `POST /api/coverage-sheets/:jobId/use`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "generate",
        "list",
        "use"
      ]
    },
    "panelId": {
      "description": "For generate and list.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "jobId": {
      "description": "For use: the coverage sheet job.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "cells": {
      "minItems": 1,
      "maxItems": 9,
      "type": "array",
      "items": {
        "type": "integer",
        "minimum": 1,
        "maximum": 9
      }
    },
    "mode": {
      "type": "string",
      "enum": [
        "this",
        "new"
      ]
    },
    "ai": {
      "type": "object",
      "properties": {
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### panel_image_tools

**分镜图像工具**

对分镜当前画面运行图像工具，每次生成新的画面版本并设为当前（旧版本保留）。无 AI：upscale（2x）、lineart、palette。蒙版编辑需要应用界面。

- **Scopes:** `panels:write` — per action, see description
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `panel.tool`, `panel.tool.ai`
- **Wraps:** `POST /api/panels/:id/tools`, `POST /api/panels/:id/guide/tools`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "panelId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "tool": {
      "type": "string",
      "enum": [
        "upscale",
        "lineart",
        "palette",
        "repair",
        "relight",
        "background",
        "colorize",
        "expression",
        "outpaint",
        "guide_clean",
        "guide_lineart"
      ]
    },
    "paletteAssetId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "strength": {
      "type": "number",
      "minimum": 0.1,
      "maximum": 1
    },
    "light": {
      "type": "string",
      "maxLength": 300
    },
    "character": {
      "type": "string",
      "maxLength": 120
    },
    "expression": {
      "type": "string",
      "maxLength": 200
    },
    "aspect": {
      "type": "string",
      "enum": [
        "9:16",
        "16:9",
        "1:1",
        "4:5",
        "2:3"
      ]
    },
    "ai": {
      "type": "object",
      "properties": {
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "panelId",
    "tool"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### find_duplicates

**查找近似重复**

无需 AI 的近似重复查找：run=true 排队扫描（轮询 get_job），run=false 读取最新报告：近似相同的分镜、非相邻分镜中相同的角色站位、跨场景相同背景，以及近似的封面/缩略图。只读或异步扫描。

- **Scopes:** `panels:read` — per action, see description
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `duplicates.scan`
- **Wraps:** `POST /api/projects/:projectId/duplicates/scan`, `GET /api/projects/:projectId/duplicates`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "run": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### compare_models

**对比图像模型**

用 2–4 个图像模型并排绘制同一个分镜。run：逐个运行（每个消耗该密钥的额度，可能需要批准）；异步返回任务。get：最新对比结果。

- **Scopes:** `panels:read` — per action, see description
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `panel.compare`, `panel.compare_pick`
- **Wraps:** `POST /api/panels/:id/compare`, `GET /api/panels/:id/compare`, `POST /api/panels/:id/compare/pick`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "run",
        "get",
        "pick"
      ]
    },
    "panelId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "runs": {
      "minItems": 2,
      "maxItems": 4,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "credentialId": {
            "description": "One of the user's saved provider keys (ids from get_server_info).",
            "type": "string",
            "format": "uuid",
            "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
          },
          "provider": {
            "description": "Use the user's first saved key for this provider kind.",
            "type": "string",
            "maxLength": 40
          },
          "model": {
            "type": "string",
            "maxLength": 200
          }
        }
      }
    },
    "jobId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "action",
    "panelId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### video_clips

**镜头视频片段**

AI 视频：某个镜头的视频片段（从画面图生视频，或仅凭文字生成），在视频渲染中替代静帧与镜头运动。models 列出视频模型及其时长、分辨率、形状、尾帧与声音支持与每秒价格。生成消耗额度（可能需要批准）。

- **Scopes:** `panels:read` — per action, see description
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `panel.clip`, `panel.clip_use`, `panel.clip_delete`, `chapter.clips`
- **Wraps:** `GET /api/video-models`, `GET /api/panels/:id/clips`, `POST /api/panels/:id/clips`, `POST /api/panels/:id/clips/use`, `DELETE /api/clips/:assetId`, `POST /api/chapters/:id/clips`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "models",
        "list",
        "generate",
        "use",
        "delete",
        "animate_chapter"
      ]
    },
    "panelId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "runs": {
      "minItems": 1,
      "maxItems": 4,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "model": {
            "description": "A video model id (default: still-motion, free).",
            "type": "string",
            "maxLength": 200
          },
          "credentialId": {
            "description": "The user's key for the model's provider (ids from get_server_info).",
            "type": "string",
            "format": "uuid",
            "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
          },
          "provider": {
            "description": "Use the user's first saved key of this provider kind (default: the model's provider).",
            "type": "string",
            "maxLength": 40
          }
        }
      }
    },
    "ai": {
      "type": "object",
      "properties": {
        "model": {
          "description": "A video model id (default: still-motion, free).",
          "type": "string",
          "maxLength": 200
        },
        "credentialId": {
          "description": "The user's key for the model's provider (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key of this provider kind (default: the model's provider).",
          "type": "string",
          "maxLength": 40
        }
      }
    },
    "seconds": {
      "type": "number",
      "minimum": 1,
      "maximum": 60
    },
    "partSeconds": {
      "type": "number",
      "minimum": 1,
      "maximum": 20
    },
    "parts": {
      "maxItems": 12,
      "type": "array",
      "items": {
        "type": "string",
        "maxLength": 600
      }
    },
    "resolution": {
      "type": "string",
      "enum": [
        "480p",
        "720p",
        "1080p"
      ]
    },
    "aspect": {
      "type": "string",
      "enum": [
        "16:9",
        "9:16",
        "1:1"
      ]
    },
    "audio": {
      "type": "boolean"
    },
    "seed": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "prompt": {
      "type": "string",
      "maxLength": 1500
    },
    "endAssetId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "assetId": {
      "anyOf": [
        {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        {
          "type": "null"
        }
      ]
    },
    "onlyMissing": {
      "type": "boolean"
    },
    "dryRun": {
      "type": "boolean"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### manage_panel_artwork

**分镜画面版本**

list：分镜的画面版本。activate：把较早版本设为当前画面（敏感）。trash：把已停用的旧版本移到回收站（delete 类）。蒙版编辑和上传自己的画面需在应用界面完成。

- **Scopes:** `panels:read`, `panels:write` — per action, see description
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes
- **Annotations:** readOnly=false, destructive=true, idempotent=true, openWorld=false
- **Approval action keys:** `panel.artwork_activate`, `panel.artwork_trash`
- **Wraps:** `GET /api/panels/:id/versions`, `POST /api/panels/:id/versions/:assetId/activate`, `DELETE /api/panels/:id/versions/:assetId`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "list",
        "activate",
        "trash"
      ]
    },
    "panelId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "assetId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "action",
    "panelId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### run_panel_check

**检查分镜画面**

check：排队对分镜当前画面做视觉检查（角色与人数，加上项目设置中开启的视觉检查项）。发现不符可触发重新绘制（按项目设置）。异步：返回任务，轮询 get_job。消耗额度（可能需要批准）。

- **Scopes:** `panels:write`, `generations:run` — per action, see description
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `panel.check`, `panel.describe_guide`, `panel.review_dismiss`
- **Wraps:** `POST /api/panels/:id/check`, `POST /api/panels/:id/guide/describe`, `POST /api/panels/:id/review/dismiss`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "panelId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "action": {
      "default": "check",
      "type": "string",
      "enum": [
        "check",
        "describe_guide",
        "dismiss_review"
      ]
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "batch": {
      "type": "boolean"
    }
  },
  "required": [
    "panelId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### manage_panel

**拆分 / 删除分镜**

split：把一个分镜拆成两个（水平或垂直）。delete：删除分镜（delete 类，可能需要批准）。

- **Scopes:** `panels:write`
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `panel.split`, `panel.delete`
- **Wraps:** `POST /api/panels/:id/split`, `DELETE /api/panels/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "split",
        "delete"
      ]
    },
    "panelId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "direction": {
      "type": "string",
      "enum": [
        "horizontal",
        "vertical"
      ]
    }
  },
  "required": [
    "action",
    "panelId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### manage_layouts

**管理页面版式**

用户保存的页面版式（含自定分镜、形状与边框，可用于其任何项目）。list、save（把页面布局保存为版式）、apply（套用到项目或章节）。

- **Scopes:** `chapters:read` — per action, see description
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `layouts.save`, `layouts.apply`
- **Wraps:** `GET /api/layouts`, `POST /api/layouts`, `POST /api/chapters/:id/apply-layouts`, `POST /api/projects/:projectId/apply-layouts`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "list",
        "save",
        "apply"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "pageId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 80
    },
    "layoutIds": {
      "maxItems": 30,
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### list_comments

**列出评论**

项目成员留下的评论线程。带 panelId：该分镜的线程及回复。带 projectId：项目线程（默认只看未解决），可按章节过滤，按最新活动排序，含位置信息。只读。

- **Scopes:** `panels:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/panels/:id/comments`, `GET /api/projects/:projectId/comments`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "panelId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "chapterId": {
      "description": "With projectId: only this chapter's threads.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "status": {
      "default": "open",
      "description": "With projectId.",
      "type": "string",
      "enum": [
        "open",
        "resolved",
        "all"
      ]
    },
    "assignedToMe": {
      "description": "With projectId: only threads assigned to the user.",
      "type": "boolean"
    }
  }
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### post_comment

**评论分镜**

在分镜上开启评论线程，或回复某个线程（threadId）。写 @username 提及项目成员，他们会收到通知。以用户身份发布，并标记为通过代理连接撰写：成员能看到它来自代理，且只有用户知道是哪个连接。

- **Scopes:** `panels:write`
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `comment.post`
- **Wraps:** `POST /api/panels/:id/comments`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "panelId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "body": {
      "type": "string",
      "minLength": 1,
      "maxLength": 4000
    },
    "threadId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "anchor": {
      "type": "object",
      "properties": {
        "x": {
          "type": "number",
          "minimum": 0,
          "maximum": 1
        },
        "y": {
          "type": "number",
          "minimum": 0,
          "maximum": 1
        }
      },
      "required": [
        "x",
        "y"
      ]
    },
    "timecodeMs": {
      "type": "integer",
      "minimum": 0,
      "maximum": 86400000
    },
    "assignTo": {
      "type": "string",
      "maxLength": 40
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "panelId",
    "body"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### resolve_comment

**解决评论线程**

在要求的事情完成后把线程标记为已解决（commentId 为线程首条评论或其中任一条），或用 resolved=false 重新打开。记录为用户通过代理连接解决。建议先用 post_comment 说明改了什么。

- **Scopes:** `panels:write`
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=true, openWorld=false
- **Approval action keys:** `comment.resolve`
- **Wraps:** `POST /api/comments/:id/resolve`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "commentId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "resolved": {
      "default": true,
      "type": "boolean"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "commentId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### assign_comment

**指派评论线程**

请项目成员处理某个评论线程（commentId；username），或传 username 为 null 取消指派。成员会收到通知。list_comments 的 assignedToMe 列出指派给自己的。

- **Scopes:** `panels:write`
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=true, openWorld=false
- **Approval action keys:** `comment.assign`
- **Wraps:** `POST /api/comments/:id/assign`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "commentId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "username": {
      "anyOf": [
        {
          "type": "string",
          "maxLength": 40
        },
        {
          "type": "null"
        }
      ]
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "commentId",
    "username"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_image

**查看图片**

以图像内容返回图片本身（不只是 id）：分镜当前画面、读者看到的页面（含气泡、音效和字幕）、角色/地点/道具/风格参考图，或项目中的任何图片。只读。

- **Scopes:** `panels:read`, `library:read`, `projects:read` — per action, see description
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/panels/:id`, `GET /api/pages/:id/render.png`, `GET /api/assets/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "kind": {
      "type": "string",
      "enum": [
        "panel",
        "page",
        "reference",
        "asset"
      ]
    },
    "id": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$",
      "description": "The panel, page, reference or asset id."
    },
    "size": {
      "default": "preview",
      "type": "string",
      "enum": [
        "thumbnail",
        "preview",
        "large"
      ]
    }
  },
  "required": [
    "kind",
    "id"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "kind": {
      "type": "string"
    },
    "id": {
      "type": "string"
    },
    "mimeType": {
      "type": "string"
    },
    "width": {
      "type": [
        "number",
        "null"
      ]
    },
    "height": {
      "type": [
        "number",
        "null"
      ]
    },
    "bytes": {
      "type": "number"
    }
  },
  "required": [
    "kind",
    "id",
    "mimeType",
    "width",
    "height",
    "bytes"
  ],
  "additionalProperties": {}
}
```

</details>

### manage_assets

**素材库与回收站**

项目保存的图片和文件，与应用中的素材与回收站页面一致。list（trash=true 查看回收站；type 过滤）、trash（不能是分镜当前画面或已锁定；delete 类）、restore。

- **Scopes:** `projects:read`, `projects:write` — per action, see description
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `asset.trash`, `asset.restore`, `asset.delete`
- **Wraps:** `GET /api/projects/:projectId/assets`, `POST /api/assets/:id/trash`, `POST /api/assets/:id/restore`, `DELETE /api/assets/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "list",
        "trash",
        "restore",
        "delete"
      ]
    },
    "projectId": {
      "description": "For list.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "assetId": {
      "description": "For trash, restore, delete.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "trash": {
      "default": false,
      "description": "list: the trash instead of live assets.",
      "type": "boolean"
    },
    "type": {
      "description": "list: only this asset type.",
      "type": "string",
      "maxLength": 40
    },
    "limit": {
      "default": 50,
      "type": "integer",
      "minimum": 1,
      "maximum": 200
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### asset_library

**搜索与归类素材**

素材库。search 按名称、类型、标签、集合、收藏、角色/地点/道具、来源、模型等过滤。tag、collect、favourite 等写操作归类素材。

- **Scopes:** `projects:read` — per action, see description
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `asset.mark`, `asset.bulk`
- **Wraps:** `GET /api/projects/:projectId/assets`, `GET /api/assets/:id`, `GET /api/assets/:id/similar`, `PUT /api/assets/:id/marks`, `POST /api/projects/:projectId/assets/bulk`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "search",
        "get",
        "similar",
        "mark",
        "bulk"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "assetId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "filters": {
      "type": "object",
      "properties": {
        "q": {
          "type": "string",
          "maxLength": 200
        },
        "type": {
          "type": "string",
          "maxLength": 40
        },
        "tag": {
          "type": "string",
          "maxLength": 60
        },
        "collection": {
          "type": "string",
          "maxLength": 60
        },
        "favourite": {
          "type": "boolean"
        },
        "characterId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "locationId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "propId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "source": {
          "type": "string",
          "enum": [
            "generated",
            "uploaded",
            "derived"
          ]
        },
        "model": {
          "type": "string",
          "maxLength": 120
        },
        "from": {
          "type": "string",
          "maxLength": 10
        },
        "to": {
          "type": "string",
          "maxLength": 10
        },
        "view": {
          "type": "string",
          "enum": [
            "unused",
            "duplicates"
          ]
        },
        "limit": {
          "default": 50,
          "type": "integer",
          "minimum": 1,
          "maximum": 200
        }
      }
    },
    "marks": {
      "type": "object",
      "properties": {
        "tags": {
          "maxItems": 50,
          "type": "array",
          "items": {
            "type": "string",
            "maxLength": 60
          }
        },
        "collections": {
          "maxItems": 50,
          "type": "array",
          "items": {
            "type": "string",
            "maxLength": 60
          }
        },
        "favourite": {
          "type": "boolean"
        },
        "licence": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "text": {
                  "type": "string",
                  "maxLength": 500
                },
                "url": {
                  "type": "string",
                  "format": "uri"
                }
              },
              "required": [
                "text"
              ]
            },
            {
              "type": "null"
            }
          ]
        }
      }
    },
    "bulk": {
      "type": "object",
      "properties": {
        "ids": {
          "minItems": 1,
          "maxItems": 500,
          "type": "array",
          "items": {
            "type": "string",
            "format": "uuid",
            "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
          }
        },
        "action": {
          "type": "string",
          "enum": [
            "tag",
            "untag",
            "collect",
            "uncollect",
            "favourite",
            "unfavourite",
            "trash",
            "restore"
          ]
        },
        "value": {
          "type": "string",
          "maxLength": 60
        }
      },
      "required": [
        "ids",
        "action"
      ]
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### list_jobs

**列出任务**

项目的 AI 生成任务，最新在前，带状态计数。可按 status、kind、targetId 或 batchId 过滤，用 cursor 分页。不含提示词（见 get_manual_prompt / get_job）。只读。

- **Scopes:** `generations:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/generations`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "status": {
      "type": "string",
      "maxLength": 100
    },
    "kind": {
      "type": "string",
      "maxLength": 100
    },
    "targetId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "batchId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "limit": {
      "default": 25,
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    },
    "cursor": {
      "type": "string",
      "maxLength": 100
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "jobs": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    },
    "counts": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    },
    "nextCursor": {
      "type": [
        "string",
        "null"
      ]
    }
  },
  "required": [
    "jobs",
    "counts",
    "nextCursor"
  ]
}
```

</details>

### get_job

**获取任务**

按 id 查询任意任务：生成（文本或图像）、旁白音频或导出/导入。queued/submitted/processing 表示仍在运行（几秒后再查，不要密集轮询）；awaiting_input 表示手动任务在等你的答案（get_manual_prompt）；completed/failed/cancelled 为最终状态。只读。

- **Scopes:** `generations:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/jobs/:id`, `GET /api/generations/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "jobId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "detail": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "jobId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "type": {
      "type": "string"
    },
    "job": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "type",
    "job"
  ],
  "additionalProperties": {}
}
```

</details>

### get_manual_prompt

**获取手动提示词**

对处于 awaiting_input 的手动任务：服务商会收到的完整编译提示词、此问题的答案格式（带注释的接口）、一个有效示例答案、已提交的答案数、上次校验错误。只读。

- **Scopes:** `generations:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/generations/:id/manual`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "jobId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "includeImages": {
      "default": true,
      "type": "boolean"
    }
  },
  "required": [
    "jobId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### submit_manual_answer

**提交手动答案**

回答手动任务等待的问题。OpenManga 会像服务商回复一样校验并应用。异步：任务重新排队，轮询 get_job；随后完成或提出下一个问题（再次 awaiting_input）。被拒绝时任务保持 awaiting_input 并给出 lastError，只修它指出的地方再提交。

- **Scopes:** `generations:run`
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `generation.manual_answer`
- **Wraps:** `POST /api/generations/:id/manual`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "jobId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "answer": {
      "anyOf": [
        {
          "type": "string",
          "minLength": 1,
          "maxLength": 2000000
        },
        {
          "type": "object",
          "propertyNames": {
            "type": "string"
          },
          "additionalProperties": {}
        }
      ],
      "description": "The answer JSON, as an object or as its text."
    }
  },
  "required": [
    "jobId",
    "answer"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "accepted": {
      "type": "boolean"
    },
    "jobId": {
      "type": "string"
    }
  },
  "required": [
    "accepted",
    "jobId"
  ]
}
```

</details>

### control_job

**取消或重试任务**

cancel：停止排队中的任务（运行中的会被要求停止）。retry：把失败或取消的生成作为新任务重新运行。重试服务商任务会再次消耗额度（可能需要批准），手动任务不花钱。

- **Scopes:** `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `job.cancel`, `generation.retry`
- **Wraps:** `POST /api/generations/:id/cancel`, `POST /api/generations/:id/retry`, `POST /api/audio-jobs/:id/cancel`, `POST /api/exports/:id/cancel`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "jobId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "action": {
      "type": "string",
      "enum": [
        "cancel",
        "retry"
      ]
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "jobId",
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### estimate_bulk_generation

**估算批量图像生成**

统计并估价页面、场景、章节、分镜列表或所有地点/道具参考图的图像生成，不启动任何内容：数量、跳过原因、预估美元、服务商/模型、项目预算、预检报告与密钥就绪情况。只读。

- **Scopes:** `generations:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `POST /api/projects/:projectId/generations/bulk (confirm=false)`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "scope": {
      "type": "object",
      "properties": {
        "pageId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "sceneId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "chapterId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "panelIds": {
          "maxItems": 500,
          "type": "array",
          "items": {
            "type": "string",
            "format": "uuid",
            "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
          }
        },
        "references": {
          "description": "One reference image for every location or every prop",
          "type": "string",
          "enum": [
            "location",
            "prop"
          ]
        }
      },
      "description": "Exactly one of pageId, sceneId, chapterId, panelIds, references."
    },
    "onlyMissing": {
      "default": true,
      "description": "Skip panels that already have artwork (default true).",
      "type": "boolean"
    },
    "batch": {
      "default": false,
      "description": "Provider batch API: half price, results within 24h.",
      "type": "boolean"
    },
    "ai": {
      "type": "object",
      "properties": {
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "type": "string",
          "maxLength": 200
        }
      }
    }
  },
  "required": [
    "projectId",
    "scope"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "count": {
      "type": "number"
    },
    "estimatedUsd": {
      "type": [
        "number",
        "null"
      ]
    },
    "estimateToken": {
      "type": "string"
    }
  },
  "required": [
    "count",
    "estimatedUsd",
    "estimateToken"
  ],
  "additionalProperties": {}
}
```

</details>

### run_bulk_generation

**运行批量图像生成**

启动 estimate_bulk_generation 估算过的图像生成（同样参数加 estimateToken）。消耗用户图像额度：始终是 spend 操作（可能需要批准）。会先重新估算，数量、价格、服务商或模型变化时以 estimate_changed 拒绝。

- **Scopes:** `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `generation.bulk`, `generation.bulk_over_budget`
- **Wraps:** `POST /api/projects/:projectId/generations/bulk (confirm=true)`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "scope": {
      "type": "object",
      "properties": {
        "pageId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "sceneId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "chapterId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "panelIds": {
          "maxItems": 500,
          "type": "array",
          "items": {
            "type": "string",
            "format": "uuid",
            "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
          }
        },
        "references": {
          "description": "One reference image for every location or every prop",
          "type": "string",
          "enum": [
            "location",
            "prop"
          ]
        }
      },
      "description": "Exactly one of pageId, sceneId, chapterId, panelIds, references."
    },
    "onlyMissing": {
      "default": true,
      "description": "Skip panels that already have artwork (default true).",
      "type": "boolean"
    },
    "batch": {
      "default": false,
      "description": "Provider batch API: half price, results within 24h.",
      "type": "boolean"
    },
    "ai": {
      "type": "object",
      "properties": {
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "estimateToken": {
      "type": "string",
      "minLength": 8,
      "maxLength": 64
    },
    "allowOverBudget": {
      "default": false,
      "description": "Only when the user explicitly chose to go over the project budget.",
      "type": "boolean"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "projectId",
    "scope",
    "estimateToken"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "batchId": {
      "type": [
        "string",
        "null"
      ]
    },
    "jobs": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    }
  },
  "required": [
    "batchId",
    "jobs"
  ],
  "additionalProperties": {}
}
```

</details>

### manage_batch

**批量批次**

list、status、pause（未开始的任务停止，运行中的完成）、resume（继续并恢复花费；可能需要批准）、poll（让 Worker 立即检查服务商批次）、cancel。

- **Scopes:** `generations:read`, `generations:run` — per action, see description
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `batch.pause`, `batch.resume`, `batch.poll`, `batch.cancel`
- **Wraps:** `GET /api/projects/:projectId/generations/batches`, `GET /api/generations/batches/:batchId`, `POST /api/generations/batches/:batchId/pause`, `POST /api/generations/batches/:batchId/resume`, `POST /api/generations/batches/:batchId/poll`, `POST /api/generations/batches/:batchId/cancel`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "list",
        "status",
        "pause",
        "resume",
        "poll",
        "cancel"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "batchId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### generate_cover

**生成封面**

为项目排队封面画面（标题由应用合成，不由模型绘制）。消耗图像额度（可能需要批准）。异步：返回任务，轮询 get_job。

- **Scopes:** `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `project.cover`
- **Wraps:** `POST /api/projects/:projectId/cover`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "title": {
      "type": "string",
      "maxLength": 200
    },
    "subtitle": {
      "default": "",
      "type": "string",
      "maxLength": 300
    },
    "composition": {
      "default": "",
      "type": "string",
      "maxLength": 2000
    },
    "characterIds": {
      "default": [],
      "maxItems": 6,
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      }
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "ai": {
      "type": "object",
      "properties": {
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "title",
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "job": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "job"
  ],
  "additionalProperties": {}
}
```

</details>

### get_chapter_narration

**获取章节旁白**

view=lines：章节的旁白行、其 TTS 片段、音频和任务状态。view=timeline：机器可读的时间线（panelId、audioAssetId、startMs、durationMs）。可限定一种语言。只读。

- **Scopes:** `narration:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/chapters/:id/narration`, `GET /api/chapters/:id/narration/timeline`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "view": {
      "default": "lines",
      "type": "string",
      "enum": [
        "lines",
        "timeline"
      ]
    },
    "language": {
      "type": "string",
      "maxLength": 16
    }
  },
  "required": [
    "chapterId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_narration_status

**旁白进度**

项目各章的合成进度：片段数、多少已有音频、还有哪些在运行。只读。

- **Scopes:** `narration:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/narration/progress`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "language": {
      "type": "string",
      "maxLength": 16
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### edit_narration

**编辑旁白**

新增、编辑、拆分或合并章节的旁白行及其分镜归属。改动会使已有音频过期。普通写操作。

- **Scopes:** `narration:write`
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `narration.edit`, `narration.delete_line`
- **Wraps:** `POST /api/chapters/:id/narration/lines`, `PATCH /api/narration-lines/:id`, `DELETE /api/narration-lines/:id`, `POST /api/narration-lines/:id/resegment`, `PATCH /api/narration-segments/:id`, `POST /api/narration-segments/:id/split`, `POST /api/narration-segments/:id/merge-next`, `POST /api/chapters/:id/narration/pauses`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "add_line",
        "update_line",
        "delete_line",
        "resegment_line",
        "update_segment",
        "split_segment",
        "merge_segment",
        "apply_pauses"
      ]
    },
    "chapterId": {
      "description": "For add_line and apply_pauses.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "lineId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "segmentId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "line": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string",
          "minLength": 1,
          "maxLength": 20000
        },
        "language": {
          "type": "string",
          "minLength": 2,
          "maxLength": 16
        },
        "panelId": {
          "default": null,
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        },
        "showOnPage": {
          "default": false,
          "type": "boolean"
        },
        "afterLineId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        }
      },
      "required": [
        "text"
      ]
    },
    "lineUpdate": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string",
          "minLength": 1,
          "maxLength": 20000
        },
        "panelId": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        },
        "showOnPage": {
          "type": "boolean"
        },
        "box": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "type": {
                  "default": "normal",
                  "type": "string",
                  "enum": [
                    "normal",
                    "thought",
                    "shout",
                    "whisper",
                    "narration",
                    "system"
                  ]
                },
                "font": {
                  "default": "Comic Neue",
                  "type": "string"
                },
                "fontSize": {
                  "default": 28,
                  "type": "number",
                  "minimum": 4,
                  "maximum": 200
                },
                "lineHeight": {
                  "default": 1.2,
                  "type": "number",
                  "minimum": 0.8,
                  "maximum": 3
                },
                "align": {
                  "default": "center",
                  "type": "string",
                  "enum": [
                    "left",
                    "center",
                    "right"
                  ]
                },
                "padding": {
                  "default": 18,
                  "type": "number",
                  "minimum": 0,
                  "maximum": 200
                },
                "background": {
                  "default": "#ffffff",
                  "type": "string"
                },
                "textColor": {
                  "default": "#111111",
                  "type": "string"
                },
                "borderColor": {
                  "default": "#111111",
                  "type": "string"
                },
                "borderWidth": {
                  "default": 3,
                  "type": "number",
                  "minimum": 0,
                  "maximum": 20
                },
                "tail": {
                  "default": true,
                  "type": "boolean"
                },
                "tailTarget": {
                  "type": "object",
                  "properties": {
                    "x": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 1
                    },
                    "y": {
                      "type": "number",
                      "minimum": 0,
                      "maximum": 1
                    }
                  },
                  "required": [
                    "x",
                    "y"
                  ]
                },
                "rotation": {
                  "default": 0,
                  "type": "number",
                  "minimum": -180,
                  "maximum": 180
                },
                "x": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 1
                },
                "y": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 1
                },
                "width": {
                  "type": "number",
                  "exclusiveMinimum": 0,
                  "maximum": 1
                },
                "height": {
                  "type": "number",
                  "exclusiveMinimum": 0,
                  "maximum": 1
                },
                "zIndex": {
                  "default": 10,
                  "type": "integer",
                  "minimum": -9007199254740991,
                  "maximum": 9007199254740991
                }
              },
              "required": [
                "x",
                "y",
                "width",
                "height"
              ]
            },
            {
              "type": "null"
            }
          ]
        },
        "order": {
          "type": "integer",
          "minimum": 1,
          "maximum": 9007199254740991
        },
        "video": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "untilPanelId": {
                  "default": null,
                  "anyOf": [
                    {
                      "type": "string",
                      "format": "uuid",
                      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
                    },
                    {
                      "type": "null"
                    }
                  ]
                },
                "startOffsetMs": {
                  "default": 0,
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 10000
                },
                "endOffsetMs": {
                  "default": 0,
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 10000
                }
              }
            },
            {
              "type": "null"
            }
          ]
        }
      }
    },
    "segmentUpdate": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string",
          "minLength": 1,
          "maxLength": 4000
        },
        "voice": {
          "anyOf": [
            {
              "type": "string",
              "maxLength": 64
            },
            {
              "type": "null"
            }
          ]
        },
        "speed": {
          "anyOf": [
            {
              "type": "number",
              "minimum": 0.5,
              "maximum": 2
            },
            {
              "type": "null"
            }
          ]
        },
        "pauseAfterMs": {
          "type": "integer",
          "minimum": 0,
          "maximum": 10000
        }
      }
    },
    "maxChars": {
      "type": "integer",
      "minimum": 40,
      "maximum": 2000
    },
    "at": {
      "description": "split_segment: character offset.",
      "type": "integer",
      "minimum": 1,
      "maximum": 9007199254740991
    },
    "language": {
      "type": "string",
      "maxLength": 16
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### run_narration_generation

**撰写旁白**

排队为章节撰写 AI 旁白。异步：返回任务，轮询 get_job。手动模式索取 NarrationDraft；服务商运行消耗额度。

- **Scopes:** `narration:write`, `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `narration.generate`, `narration.regenerate`
- **Wraps:** `POST /api/chapters/:id/narration/generate`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "style": {
      "default": "",
      "type": "string",
      "maxLength": 500
    },
    "replace": {
      "default": false,
      "type": "boolean"
    },
    "wordsPerPanel": {
      "type": "integer",
      "minimum": 5,
      "maximum": 80
    },
    "language": {
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "batch": {
      "type": "boolean"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "chapterId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "job": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "job"
  ],
  "additionalProperties": {}
}
```

</details>

### synthesize_narration

**合成旁白音频**

排队为章节的旁白行合成语音（本地 Kokoro 或云语音）。异步：返回任务，轮询 get_job。使用云语音会消耗额度（可能需要批准）。

- **Scopes:** `narration:write`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `narration.synthesize`, `narration.cancel`
- **Wraps:** `POST /api/narration-segments/:id/synthesize`, `POST /api/chapters/:id/narration/synthesize`, `POST /api/chapters/:id/narration/synthesize/cancel`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "segmentId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "voice": {
      "type": "string",
      "maxLength": 128
    },
    "speed": {
      "type": "number",
      "minimum": 0.5,
      "maximum": 2
    },
    "force": {
      "default": false,
      "description": "Segment: re-synthesize even if audio exists.",
      "type": "boolean"
    },
    "onlyMissing": {
      "default": true,
      "description": "Chapter: only segments without current audio.",
      "type": "boolean"
    },
    "language": {
      "type": "string",
      "maxLength": 16
    },
    "ai": {
      "type": "object",
      "properties": {
        "credentialId": {
          "description": "A saved speech-provider key; omit for the server's local voice (free).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "cancel": {
      "default": false,
      "type": "boolean"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  }
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### run_narration_lint

**检查旁白（QA）**

排队旁白 QA：重复开头、名称滥用、近似重复、复述对白、跨章重复、拥挤与静默镜头和节奏。异步：返回任务，轮询 get_job；结果用 get_narration_qa 读取。

- **Scopes:** `narration:write`, `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `narration.lint`
- **Wraps:** `POST /api/chapters/:id/narration/lint`, `POST /api/projects/:projectId/narration/lint`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "language": {
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "semantic": {
      "default": false,
      "type": "boolean"
    },
    "audio": {
      "default": false,
      "type": "boolean"
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  }
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_narration_qa

**旁白 QA 发现与密度**

一个项目的旁白 QA 发现（每项可审阅、忽略或修复）和每章的密度检查。可按章节和状态过滤。只读。

- **Scopes:** `narration:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/narration/findings`, `GET /api/projects/:projectId/narration/density`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "view": {
      "default": "findings",
      "type": "string",
      "enum": [
        "findings",
        "density"
      ]
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "status": {
      "type": "string",
      "enum": [
        "open",
        "ignored",
        "fixed"
      ]
    },
    "kind": {
      "type": "string",
      "maxLength": 40
    },
    "language": {
      "type": "string",
      "maxLength": 16
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### update_narration_finding

**忽略或重新打开旁白发现**

把一条旁白 QA 发现标记为忽略，或重新打开。普通写操作。

- **Scopes:** `narration:write`
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes
- **Annotations:** readOnly=false, destructive=false, idempotent=true, openWorld=false
- **Approval action keys:** `narration.finding`
- **Wraps:** `PATCH /api/narration-findings/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "findingId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "status": {
      "type": "string",
      "enum": [
        "open",
        "ignored"
      ]
    }
  },
  "required": [
    "findingId",
    "status"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### propose_narration_fix

**提出旁白修复**

排队只改写被标记旁白行的方案，先给出差异再审阅。异步：返回任务，轮询 get_job。应用用 apply_narration_fix。

- **Scopes:** `narration:write`, `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `narration.fix`
- **Wraps:** `POST /api/chapters/:id/narration/fix`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "findingIds": {
      "minItems": 1,
      "maxItems": 100,
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      }
    },
    "language": {
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "findingIds",
    "chapterId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "job": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "job"
  ],
  "additionalProperties": {}
}
```

</details>

### apply_narration_fix

**应用旁白修复**

应用审阅过的旁白修复：只有你保留的行会被改写并重新配音。

- **Scopes:** `narration:write`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `narration.fix_apply`
- **Wraps:** `POST /api/chapters/:id/narration/fix/apply`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "jobId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "lineIds": {
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      }
    },
    "revoice": {
      "default": true,
      "type": "boolean"
    },
    "recheck": {
      "default": false,
      "type": "boolean"
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "ai": {
      "type": "object",
      "properties": {
        "credentialId": {
          "description": "A saved speech-provider key; omit for the server's local voice (free).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "type": "string",
          "maxLength": 200
        }
      }
    }
  },
  "required": [
    "jobId",
    "chapterId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### delete_narration_audio

**删除旁白音频**

删除某章或整个项目的旁白音频（旁白行保留，可重新合成）。delete 类（可能需要批准）。

- **Scopes:** `narration:write`
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes
- **Annotations:** readOnly=false, destructive=true, idempotent=true, openWorld=false
- **Approval action keys:** `narration.delete_audio`
- **Wraps:** `DELETE /api/chapters/:id/narration/audio`, `DELETE /api/projects/:projectId/narration/audio`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "language": {
      "description": "Chapter only: delete just this track.",
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    }
  }
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "files": {
      "type": "number"
    },
    "bytes": {
      "type": "number"
    },
    "segments": {
      "type": "number"
    }
  },
  "required": [
    "files",
    "bytes",
    "segments"
  ],
  "additionalProperties": {}
}
```

</details>

### get_timing

**时序检查**

看哪些镜头停留过长或一闪而过、画面停滞或音频过静，以及每章离目标时长多远。只读。

- **Scopes:** `narration:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/chapters/:id/timing`, `GET /api/projects/:projectId/timing`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "minHoldMs": {
      "description": "The export minimum hold to time against.",
      "type": "integer",
      "minimum": 500,
      "maximum": 30000
    },
    "language": {
      "type": "string",
      "maxLength": 16
    }
  }
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### apply_timing_fix

**应用时序修复**

应用审阅过的时序修复：把长句分摊到后续镜头、调整停留、或按词数预算重写台词并只重新配音这些行。

- **Scopes:** `narration:write`, `panels:write`
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes
- **Annotations:** readOnly=false, destructive=false, idempotent=true, openWorld=false
- **Approval action keys:** `timing.apply`
- **Wraps:** `POST /api/chapters/:id/timing/apply`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "spread": {
      "type": "object",
      "properties": {
        "lineId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "untilPanelId": {
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        }
      },
      "required": [
        "lineId",
        "untilPanelId"
      ]
    },
    "hold": {
      "type": "object",
      "properties": {
        "panelId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "holdMs": {
          "anyOf": [
            {
              "type": "integer",
              "minimum": 500,
              "maximum": 60000
            },
            {
              "type": "null"
            }
          ]
        }
      },
      "required": [
        "panelId",
        "holdMs"
      ]
    }
  },
  "required": [
    "chapterId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### retime_narration

**压缩或扩展旁白**

排队按各自词数预算改写选定的旁白行，使章节达到目标时长。只提出方案，应用需另一步。异步：返回任务，轮询 get_job。

- **Scopes:** `narration:write`, `generations:run`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `narration.retime`, `narration.retime_apply`
- **Wraps:** `POST /api/chapters/:id/narration/retime`, `POST /api/chapters/:id/narration/retime/:jobId/apply`, `POST /api/chapters/:id/narration/synthesize`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "start",
        "apply"
      ]
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "lines": {
      "description": "start: the lines and their word budgets.",
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "lineId": {
            "type": "string",
            "format": "uuid",
            "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
          },
          "words": {
            "type": "integer",
            "minimum": 3,
            "maximum": 400
          }
        },
        "required": [
          "lineId",
          "words"
        ]
      }
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "jobId": {
      "description": "apply: the finished start job.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "lineIds": {
      "description": "apply: the rewrites to keep.",
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      }
    },
    "ttsAi": {
      "type": "object",
      "properties": {
        "credentialId": {
          "description": "A saved speech-provider key; omit for the server's local voice (free).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "action",
    "chapterId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### create_export

**创建导出**

为项目排队导出（页面 PNG/JPG、PDF、PSD/分层包、CBZ、EPUB、条漫、视频、Shorts、轮播、引用图、YouTube 包、音频包、项目 JSON、ZIP、代理交接包）。异步：返回任务，轮询 get_job；结果用 list_exports。

- **Scopes:** `exports:create`
- **Sensitivity:** sensitive-write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `project.export`
- **Wraps:** `POST /api/projects/:projectId/exports`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "kind": {
      "type": "string",
      "enum": [
        "png_pages",
        "jpg_pages",
        "pdf",
        "cbz",
        "epub",
        "webtoon",
        "zip_package",
        "project_json",
        "narration_audio",
        "timeline",
        "agent_package",
        "video_pages",
        "video_panels",
        "video_shorts",
        "youtube_package",
        "carousel",
        "quote_image",
        "print_cover",
        "print_preflight",
        "psd_pages",
        "layered_package"
      ]
    },
    "chapterId": {
      "default": null,
      "anyOf": [
        {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        {
          "type": "null"
        }
      ]
    },
    "pageIds": {
      "maxItems": 500,
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      }
    },
    "panelIds": {
      "minItems": 1,
      "maxItems": 100,
      "type": "array",
      "items": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      }
    },
    "label": {
      "type": "string",
      "maxLength": 60
    },
    "social": {
      "type": "object",
      "properties": {
        "title": {
          "default": "",
          "type": "string",
          "maxLength": 150
        },
        "caption": {
          "default": "",
          "type": "string",
          "maxLength": 2200
        }
      }
    },
    "still": {
      "default": {
        "aspect": "4:5",
        "text": ""
      },
      "type": "object",
      "properties": {
        "aspect": {
          "default": "4:5",
          "type": "string",
          "enum": [
            "1:1",
            "4:5"
          ]
        },
        "text": {
          "default": "",
          "type": "string",
          "maxLength": 300
        }
      }
    },
    "scale": {
      "default": 1,
      "type": "number",
      "minimum": 0.25,
      "maximum": 3
    },
    "jpgQuality": {
      "default": 90,
      "type": "integer",
      "minimum": 40,
      "maximum": 100
    },
    "pdf": {
      "default": {
        "pageSize": "source",
        "marginMm": 0,
        "bleedMm": 0,
        "dpi": 300,
        "rectoChapters": false,
        "toc": false
      },
      "type": "object",
      "properties": {
        "pageSize": {
          "default": "source",
          "type": "string",
          "enum": [
            "source",
            "A4",
            "A5",
            "B5",
            "letter",
            "tankobon",
            "kdp_5x8",
            "kdp_5_5x8_5",
            "kdp_6x9",
            "kdp_7x10",
            "kdp_8_5x11"
          ]
        },
        "marginMm": {
          "default": 0,
          "type": "number",
          "minimum": 0,
          "maximum": 50
        },
        "bleedMm": {
          "default": 0,
          "type": "number",
          "minimum": 0,
          "maximum": 10
        },
        "dpi": {
          "default": 300,
          "type": "integer",
          "minimum": 72,
          "maximum": 600
        },
        "readingDirection": {
          "type": "string",
          "enum": [
            "ltr",
            "rtl",
            "vertical"
          ]
        },
        "rectoChapters": {
          "default": false,
          "type": "boolean"
        },
        "toc": {
          "default": false,
          "type": "boolean"
        },
        "metadata": {
          "type": "object",
          "properties": {
            "title": {
              "type": "string",
              "maxLength": 300
            },
            "author": {
              "type": "string",
              "maxLength": 200
            },
            "subject": {
              "type": "string",
              "maxLength": 2000
            },
            "keywords": {
              "maxItems": 30,
              "type": "array",
              "items": {
                "type": "string",
                "minLength": 1,
                "maxLength": 60
              }
            },
            "language": {
              "type": "string",
              "minLength": 2,
              "maxLength": 16
            }
          }
        }
      }
    },
    "print": {
      "default": {
        "paper": "white"
      },
      "type": "object",
      "properties": {
        "paper": {
          "default": "white",
          "type": "string",
          "enum": [
            "white",
            "cream",
            "color"
          ]
        },
        "pageCount": {
          "type": "integer",
          "minimum": 1,
          "maximum": 2000
        },
        "paperThicknessMm": {
          "type": "number",
          "minimum": 0.03,
          "maximum": 0.3
        }
      }
    },
    "webtoon": {
      "default": {
        "split": true,
        "exactHeight": false,
        "format": "jpg"
      },
      "type": "object",
      "properties": {
        "width": {
          "type": "integer",
          "minimum": 320,
          "maximum": 2000
        },
        "gap": {
          "type": "integer",
          "minimum": 0,
          "maximum": 1000
        },
        "split": {
          "default": true,
          "type": "boolean"
        },
        "maxChunkHeight": {
          "type": "integer",
          "minimum": 1000,
          "maximum": 40000
        },
        "exactHeight": {
          "default": false,
          "type": "boolean"
        },
        "format": {
          "default": "jpg",
          "type": "string",
          "enum": [
            "png",
            "jpg"
          ]
        }
      }
    },
    "audio": {
      "default": {
        "format": "mp3",
        "normalize": true
      },
      "type": "object",
      "properties": {
        "format": {
          "default": "mp3",
          "type": "string",
          "enum": [
            "wav",
            "mp3",
            "ogg"
          ]
        },
        "normalize": {
          "default": true,
          "type": "boolean"
        }
      }
    },
    "includeAssets": {
      "default": true,
      "type": "boolean"
    },
    "video": {
      "default": {
        "fps": 30,
        "minHoldMs": 2500,
        "framing": "width",
        "pageHeightRatio": 0.96,
        "maxScrollPxPerSec": 60,
        "zoom": 0.06,
        "breathMs": 150
      },
      "type": "object",
      "properties": {
        "height": {
          "anyOf": [
            {
              "type": "number",
              "const": 720
            },
            {
              "type": "number",
              "const": 1080
            },
            {
              "type": "number",
              "const": 1440
            }
          ]
        },
        "fps": {
          "default": 30,
          "type": "integer",
          "minimum": 12,
          "maximum": 60
        },
        "minHoldMs": {
          "default": 2500,
          "type": "integer",
          "minimum": 500,
          "maximum": 30000
        },
        "framing": {
          "default": "width",
          "type": "string",
          "enum": [
            "width",
            "height",
            "scroll"
          ]
        },
        "pageWidthRatio": {
          "type": "number",
          "minimum": 0.3,
          "maximum": 1
        },
        "pageHeightRatio": {
          "default": 0.96,
          "type": "number",
          "minimum": 0.5,
          "maximum": 1
        },
        "maxScrollPxPerSec": {
          "default": 60,
          "type": "number",
          "minimum": 10,
          "maximum": 400
        },
        "zoom": {
          "default": 0.06,
          "type": "number",
          "minimum": 0,
          "maximum": 0.2
        },
        "breathMs": {
          "default": 150,
          "type": "integer",
          "minimum": 0,
          "maximum": 2000
        },
        "maxDurationMs": {
          "type": "integer",
          "minimum": 10000,
          "maximum": 86400000
        },
        "aspect": {
          "type": "string",
          "enum": [
            "16:9",
            "9:16",
            "1:1"
          ]
        },
        "shortsSeconds": {
          "type": "integer",
          "minimum": 15,
          "maximum": 600
        },
        "captions": {
          "type": "string",
          "enum": [
            "off",
            "bottom",
            "center",
            "two_line"
          ]
        },
        "hook": {
          "type": "string",
          "maxLength": 200
        },
        "hookId": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        }
      }
    },
    "language": {
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    },
    "target": {
      "type": "string",
      "maxLength": 40
    },
    "provenance": {
      "default": false,
      "type": "boolean"
    },
    "acknowledgeIssues": {
      "default": false,
      "type": "boolean"
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "kind",
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "job": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "job"
  ],
  "additionalProperties": {}
}
```

</details>

### edit_video

**用自然语言编辑视频**

把编辑的指示转成时间线编辑（停顿、停留、镜头取舍与运动、标题卡、场景切换淡出），先预览再应用。异步：返回任务，轮询 get_job。

- **Scopes:** `generations:run` — per action, see description
- **Sensitivity:** sensitive-write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `video.edit_propose`, `video.edit_apply`
- **Wraps:** `POST /api/projects/:projectId/video-edits`, `POST /api/projects/:projectId/video-edits/:jobId/apply`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "propose",
        "apply"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "instruction": {
      "description": "propose: what to change, in words.",
      "type": "string",
      "minLength": 3,
      "maxLength": 2000
    },
    "jobId": {
      "description": "apply: the propose job.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "ops": {
      "description": "apply: the edits to apply; left out, all proposed.",
      "maxItems": 60,
      "type": "array",
      "items": {
        "oneOf": [
          {
            "type": "object",
            "properties": {
              "op": {
                "type": "string",
                "const": "pauses"
              },
              "chapterId": {
                "anyOf": [
                  {
                    "type": "string",
                    "format": "uuid",
                    "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
                  },
                  {
                    "type": "null"
                  }
                ]
              },
              "maxPauseMs": {
                "anyOf": [
                  {
                    "type": "integer",
                    "minimum": 0,
                    "maximum": 10000
                  },
                  {
                    "type": "null"
                  }
                ]
              },
              "pauseScale": {
                "anyOf": [
                  {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 4
                  },
                  {
                    "type": "null"
                  }
                ]
              }
            },
            "required": [
              "op",
              "chapterId",
              "maxPauseMs",
              "pauseScale"
            ]
          },
          {
            "type": "object",
            "properties": {
              "op": {
                "type": "string",
                "const": "holds"
              },
              "chapterId": {
                "anyOf": [
                  {
                    "type": "string",
                    "format": "uuid",
                    "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
                  },
                  {
                    "type": "null"
                  }
                ]
              },
              "holdMs": {
                "anyOf": [
                  {
                    "type": "integer",
                    "minimum": 500,
                    "maximum": 60000
                  },
                  {
                    "type": "null"
                  }
                ]
              }
            },
            "required": [
              "op",
              "chapterId",
              "holdMs"
            ]
          },
          {
            "type": "object",
            "properties": {
              "op": {
                "type": "string",
                "const": "shot"
              },
              "panelId": {
                "type": "string",
                "format": "uuid",
                "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
              },
              "disabled": {
                "type": "boolean"
              },
              "motion": {
                "type": "string",
                "enum": [
                  "auto",
                  "static",
                  "pan-left",
                  "pan-right",
                  "pan-up",
                  "pan-down",
                  "push-in",
                  "pull-out"
                ]
              },
              "fade": {
                "type": "string",
                "enum": [
                  "auto",
                  "on",
                  "off"
                ]
              }
            },
            "required": [
              "op",
              "panelId"
            ]
          },
          {
            "type": "object",
            "properties": {
              "op": {
                "type": "string",
                "const": "card"
              },
              "which": {
                "type": "string",
                "enum": [
                  "intro",
                  "outro",
                  "chapter"
                ]
              },
              "chapterId": {
                "anyOf": [
                  {
                    "type": "string",
                    "format": "uuid",
                    "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
                  },
                  {
                    "type": "null"
                  }
                ]
              },
              "card": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "title": {
                        "default": "",
                        "type": "string",
                        "maxLength": 120
                      },
                      "subtitle": {
                        "default": "",
                        "type": "string",
                        "maxLength": 200
                      },
                      "durationMs": {
                        "default": 3000,
                        "type": "integer",
                        "minimum": 1000,
                        "maximum": 15000
                      }
                    }
                  },
                  {
                    "type": "null"
                  }
                ]
              }
            },
            "required": [
              "op",
              "which",
              "chapterId",
              "card"
            ]
          },
          {
            "type": "object",
            "properties": {
              "op": {
                "type": "string",
                "const": "scene_fades"
              },
              "on": {
                "type": "boolean"
              }
            },
            "required": [
              "op",
              "on"
            ]
          }
        ]
      }
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "action",
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### export_targets

**平台导出目标**

各发布平台的导出目标及其限制与说明。只读。

- **Scopes:** `exports:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/export-targets`, `GET /api/projects/:projectId/export-targets/:key/check`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "list",
        "check"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "key": {
      "type": "string",
      "maxLength": 40
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "minHoldMs": {
      "type": "integer",
      "minimum": 500,
      "maximum": 30000
    },
    "durationMs": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "images": {
      "type": "integer",
      "minimum": 0,
      "maximum": 1000
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_accessibility

**无障碍检查与文字稿**

项目的无障碍检查：缺少 alt 文本的分镜、字幕与文字稿状态。只读。

- **Scopes:** `chapters:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/accessibility`, `GET /api/projects/:projectId/transcript`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "check",
        "transcript"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "language": {
      "type": "string",
      "minLength": 2,
      "maxLength": 16
    }
  },
  "required": [
    "action",
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_provenance

**来源记录**

项目的生成来源记录：每次生成使用的模型与服务商、素材的字体与音乐许可。只读。

- **Scopes:** `exports:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/provenance`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "format": {
      "default": "json",
      "type": "string",
      "enum": [
        "json",
        "md"
      ]
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### suggest_shorts

**建议 Shorts 剪辑**

从故事中挑出戏剧性镜头，为竖屏预告/Shorts 提出剪辑方案，可调整后再渲染。只读（渲染用 create_export）。

- **Scopes:** `exports:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/shorts`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "language": {
      "type": "string",
      "maxLength": 16
    },
    "minHoldMs": {
      "type": "integer",
      "minimum": 500,
      "maximum": 30000
    },
    "lengthSeconds": {
      "type": "integer",
      "minimum": 30,
      "maximum": 600
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "shots": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    }
  },
  "required": [
    "shots"
  ],
  "additionalProperties": {}
}
```

</details>

### suggest_repurpose

**建议再创作方案**

为一个项目提出多个互不重叠的 Shorts、预告、先导、Instagram 轮播和引用图方案。只读（渲染用 create_export）。

- **Scopes:** `exports:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/repurpose`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "shorts": {
      "description": "How many Shorts to suggest (default 3).",
      "type": "integer",
      "minimum": 1,
      "maximum": 10
    },
    "language": {
      "type": "string",
      "maxLength": 16
    },
    "minHoldMs": {
      "type": "integer",
      "minimum": 500,
      "maximum": 30000
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### write_social_copy

**撰写社交文案**

为剪出的各项撰写社交标题与文案。异步：返回任务，轮询 get_job。消耗额度（可能需要批准）。

- **Scopes:** `generations:run`, `projects:write`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `repurpose.copy`
- **Wraps:** `POST /api/projects/:projectId/repurpose/copy`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "itemIds": {
      "maxItems": 40,
      "type": "array",
      "items": {
        "type": "string",
        "maxLength": 40
      }
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "job": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "job"
  ],
  "additionalProperties": {}
}
```

</details>

### list_exports

**列出导出**

项目的导出任务与文件，最新在前，含状态、大小与可下载链接。只读。

- **Scopes:** `exports:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/exports`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "limit": {
      "default": 25,
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "jobs": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    }
  },
  "required": [
    "jobs"
  ],
  "additionalProperties": {}
}
```

</details>

### delete_exports

**删除导出**

删除已完成的导出，含其文件。delete 类（可能需要批准）。

- **Scopes:** `exports:create`
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes
- **Annotations:** readOnly=false, destructive=true, idempotent=true, openWorld=false
- **Approval action keys:** `export.delete`, `export.delete_all`
- **Wraps:** `DELETE /api/exports/:id`, `DELETE /api/projects/:projectId/exports`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "exportId": {
      "description": "One export job (ids from list_exports).",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "projectId": {
      "description": "With all=true: every finished export of this project.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "all": {
      "default": false,
      "type": "boolean"
    }
  }
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "exports": {
      "type": "number"
    },
    "files": {
      "type": "number"
    },
    "bytes": {
      "type": "number"
    }
  },
  "required": [
    "exports",
    "files",
    "bytes"
  ],
  "additionalProperties": {}
}
```

</details>

### estimate_production_run

**估算制作运行**

在启动制作运行前按章节逐项估价（规划、提示词、分镜、旁白、参考图、缩略图），拆出立即运行与等待半价批量的部分，并给出将占用的磁盘与剩余预算。只读。

- **Scopes:** `projects:read`, `generations:run`
- **Sensitivity:** read
- **Idempotent:** yes — accepts `idempotencyKey`
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `POST /api/projects/:projectId/production-runs/estimate`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "reviewGates": {
      "default": true,
      "description": "Pause for the user after the analysis, after the references and before the final render.",
      "type": "boolean"
    },
    "preparePrompts": {
      "default": true,
      "description": "Prepare panel prompts with the text model before drawing.",
      "type": "boolean"
    },
    "render": {
      "default": true,
      "description": "Render the video at the end.",
      "type": "boolean"
    },
    "youtube": {
      "description": "Also write the YouTube text and export the package (default: film projects).",
      "type": "boolean"
    },
    "ai": {
      "description": "The provider keys the run uses.",
      "type": "object",
      "properties": {
        "text": {
          "type": "object",
          "properties": {
            "manual": {
              "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
              "type": "boolean"
            },
            "credentialId": {
              "description": "One of the user's saved provider keys (ids from get_server_info).",
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            "provider": {
              "description": "Use the user's first saved key for this provider kind.",
              "type": "string",
              "maxLength": 40
            },
            "model": {
              "description": "Model id; defaults to the provider's first model.",
              "type": "string",
              "maxLength": 200
            }
          }
        },
        "image": {
          "type": "object",
          "properties": {
            "credentialId": {
              "description": "One of the user's saved provider keys (ids from get_server_info).",
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            "provider": {
              "description": "Use the user's first saved key for this provider kind.",
              "type": "string",
              "maxLength": 40
            },
            "model": {
              "type": "string",
              "maxLength": 200
            }
          }
        }
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    },
    "update": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### get_staleness

**过期内容**

从故事到视频，哪些步骤已过期：修改过的故事需要重新分析，章节的规划或旁白需要重做，视频需要重渲染。只读。

- **Scopes:** `projects:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/staleness`, `GET /api/projects/:projectId/staleness/why`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "why": {
      "default": false,
      "description": "Also explain each stage item by item (why: per stage, each chapter or panel behind the count, what changed under it and what an update would redo)",
      "type": "boolean"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "stages": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    },
    "stalePlans": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    },
    "staleNarration": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    },
    "publishing": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    },
    "why": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    }
  },
  "required": [
    "stages",
    "stalePlans",
    "staleNarration",
    "publishing"
  ],
  "additionalProperties": {}
}
```

</details>

### get_project_health

**项目健康**

项目是否可以发布，以及每个阻塞问题及其修复位置。只读。

- **Scopes:** `projects:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/projects/:projectId/health`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "verdict": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    },
    "items": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    },
    "spend": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    },
    "disk": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "verdict",
    "items",
    "spend",
    "disk"
  ],
  "additionalProperties": {}
}
```

</details>

### keep_publishing_text

**保留 YouTube 文案或缩略图标题**

把当前 YouTube 文案或缩略图标题标记为保留，使生产更新不再重写它。普通写操作。

- **Scopes:** `projects:write`
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes
- **Annotations:** readOnly=false, destructive=false, idempotent=true, openWorld=false
- **Approval action keys:** `project.keep_current`
- **Wraps:** `POST /api/projects/:projectId/keep-current`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "item": {
      "type": "string",
      "enum": [
        "youtube_text",
        "thumbnail"
      ]
    }
  },
  "required": [
    "projectId",
    "item"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### keep_stale_chapter

**保留章节规划或旁白**

把章节的规划或旁白标记为保留，使更新制作时不重做它。普通写操作。

- **Scopes:** `chapters:write`
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes
- **Annotations:** readOnly=false, destructive=false, idempotent=true, openWorld=false
- **Approval action keys:** `chapter.keep`
- **Wraps:** `POST /api/chapters/:id/keep`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "chapterId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "stage": {
      "type": "string",
      "enum": [
        "plan",
        "narration"
      ]
    }
  },
  "required": [
    "chapterId",
    "stage"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### start_production_run

**启动制作运行**

一键运行整条流水线：分析、参考图、章节规划、提示词、画面、旁白、音频、缩略图、视频与 YouTube 包，跳过已存在的内容，可在你要求处暂停审阅，花费不超过项目预算。异步：返回任务，轮询 get_job。消耗额度（可能需要批准）。

- **Scopes:** `generations:run` — per action, see description
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `production.run`
- **Wraps:** `POST /api/projects/:projectId/production-runs`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "reviewGates": {
      "default": true,
      "description": "Pause for the user after the analysis, after the references and before the final render.",
      "type": "boolean"
    },
    "preparePrompts": {
      "default": true,
      "description": "Prepare panel prompts with the text model before drawing.",
      "type": "boolean"
    },
    "render": {
      "default": true,
      "description": "Render the video at the end.",
      "type": "boolean"
    },
    "youtube": {
      "description": "Also write the YouTube text and export the package (default: film projects).",
      "type": "boolean"
    },
    "ai": {
      "description": "The provider keys the run uses.",
      "type": "object",
      "properties": {
        "text": {
          "type": "object",
          "properties": {
            "manual": {
              "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
              "type": "boolean"
            },
            "credentialId": {
              "description": "One of the user's saved provider keys (ids from get_server_info).",
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            "provider": {
              "description": "Use the user's first saved key for this provider kind.",
              "type": "string",
              "maxLength": 40
            },
            "model": {
              "description": "Model id; defaults to the provider's first model.",
              "type": "string",
              "maxLength": 200
            }
          }
        },
        "image": {
          "type": "object",
          "properties": {
            "credentialId": {
              "description": "One of the user's saved provider keys (ids from get_server_info).",
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            "provider": {
              "description": "Use the user's first saved key for this provider kind.",
              "type": "string",
              "maxLength": 40
            },
            "model": {
              "type": "string",
              "maxLength": 200
            }
          }
        }
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "run": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "run"
  ],
  "additionalProperties": {}
}
```

</details>

### update_production

**更新制作**

只运行已过期的步骤：重新分析修订后的故事（先列出变化供批准）、保留已有章节的页面、只重新编码变化过的镜头。异步：返回任务，轮询 get_job。

- **Scopes:** `generations:run` — per action, see description
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `production.update`
- **Wraps:** `POST /api/projects/:projectId/production-runs (update=true)`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "reviewGates": {
      "default": true,
      "description": "Pause for the user after the analysis, after the references and before the final render.",
      "type": "boolean"
    },
    "preparePrompts": {
      "default": true,
      "description": "Prepare panel prompts with the text model before drawing.",
      "type": "boolean"
    },
    "render": {
      "default": true,
      "description": "Render the video at the end.",
      "type": "boolean"
    },
    "youtube": {
      "description": "Also write the YouTube text and export the package (default: film projects).",
      "type": "boolean"
    },
    "ai": {
      "description": "The provider keys the run uses.",
      "type": "object",
      "properties": {
        "text": {
          "type": "object",
          "properties": {
            "manual": {
              "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
              "type": "boolean"
            },
            "credentialId": {
              "description": "One of the user's saved provider keys (ids from get_server_info).",
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            "provider": {
              "description": "Use the user's first saved key for this provider kind.",
              "type": "string",
              "maxLength": 40
            },
            "model": {
              "description": "Model id; defaults to the provider's first model.",
              "type": "string",
              "maxLength": 200
            }
          }
        },
        "image": {
          "type": "object",
          "properties": {
            "credentialId": {
              "description": "One of the user's saved provider keys (ids from get_server_info).",
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            "provider": {
              "description": "Use the user's first saved key for this provider kind.",
              "type": "string",
              "maxLength": 40
            },
            "model": {
              "type": "string",
              "maxLength": 200
            }
          }
        }
      }
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "projectId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "run": {
      "type": "object",
      "properties": {},
      "additionalProperties": {}
    }
  },
  "required": [
    "run"
  ],
  "additionalProperties": {}
}
```

</details>

### get_production_run

**制作运行**

项目的制作运行及其步骤、进度、花费与未解决项。只读。

- **Scopes:** `generations:read`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/production-runs/:id`, `GET /api/projects/:projectId/production-runs`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "runId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  }
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### continue_production_run

**继续制作运行**

从暂停处继续一次制作运行。异步：返回任务，轮询 get_job。

- **Scopes:** `generations:run` — per action, see description
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no — accepts `idempotencyKey`
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `production.continue`
- **Wraps:** `POST /api/production-runs/:id/continue`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "runId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "idempotencyKey": {
      "description": "Optional client request id. Retrying with the same key and arguments returns the first result instead of repeating the action; the same key with different arguments is a conflict.",
      "type": "string",
      "minLength": 8,
      "maxLength": 128,
      "pattern": "^[\\w.:-]+$"
    }
  },
  "required": [
    "runId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### cancel_production_run

**停止制作运行**

取消制作运行：尚未开始的任务取消，已在服务商处运行的任务会完成。敏感（可能需要批准）。

- **Scopes:** `generations:run`
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** yes
- **Annotations:** readOnly=false, destructive=false, idempotent=true, openWorld=false
- **Approval action keys:** `production.cancel`
- **Wraps:** `POST /api/production-runs/:id/cancel`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "runId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "jobs": {
      "default": true,
      "description": "Also cancel the run's queued jobs (default). false stops the orchestration only.",
      "type": "boolean"
    }
  },
  "required": [
    "runId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### list_experts

**列出专家**

内置与自定义的头脑风暴专家（选题、标题、缩略图、故事、角色、世界观、钩子、旁白、试读、频道策略等）。只读。

- **Scopes:** `experts:use`
- **Sensitivity:** read
- **Idempotent:** yes
- **Annotations:** readOnly=true, destructive=false, idempotent=true, openWorld=false

- **Wraps:** `GET /api/experts`, `GET /api/expert-chats`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "chats": {
      "default": false,
      "type": "boolean"
    },
    "limit": {
      "default": 25,
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    }
  }
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### manage_expert_chat

**专家对话**

创建、列出或读取与专家的对话，选择模型、关联项目和图片。只读与普通写操作。

- **Scopes:** `experts:use`
- **Sensitivity:** delete (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=true, idempotent=false, openWorld=false
- **Approval action keys:** `expert_chat.create`, `expert_chat.rename`, `expert_chat.delete`
- **Wraps:** `POST /api/expert-chats`, `GET /api/expert-chats/:id`, `PATCH /api/expert-chats/:id`, `DELETE /api/expert-chats/:id`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "create",
        "get",
        "rename",
        "delete"
      ]
    },
    "chatId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "create": {
      "type": "object",
      "properties": {
        "expert": {
          "type": "string",
          "minLength": 1,
          "maxLength": 100
        },
        "projectId": {
          "default": null,
          "anyOf": [
            {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            {
              "type": "null"
            }
          ]
        }
      },
      "required": [
        "expert"
      ]
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "limit": {
      "default": 20,
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    },
    "before": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    }
  },
  "required": [
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### send_expert_message

**给专家发消息**

在对话中向专家发送一条消息；回复由文本任务写出，可选附带一张生成的图像。异步：返回任务，轮询 get_job。消耗额度（可能需要批准）。

- **Scopes:** `experts:use`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `expert.message`
- **Wraps:** `POST /api/expert-chats/:id/messages`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "chatId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "text": {
      "type": "string",
      "maxLength": 50000
    },
    "generateImage": {
      "default": false,
      "type": "boolean"
    },
    "aspectRatio": {
      "default": 1,
      "type": "number",
      "minimum": 0.25,
      "maximum": 4
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "imageAi": {
      "type": "object",
      "properties": {
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "type": "string",
          "maxLength": 200
        }
      }
    }
  },
  "required": [
    "chatId",
    "text"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### answer_expert_reply

**粘贴专家回复**

把手动模式等待中的专家回复以粘贴文本（可选图片）提交。普通写操作。

- **Scopes:** `experts:use`
- **Sensitivity:** write (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `expert.answer`
- **Wraps:** `POST /api/expert-messages/:id/answer`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "messageId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "text": {
      "type": "string",
      "minLength": 1,
      "maxLength": 100000
    }
  },
  "required": [
    "messageId",
    "text"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### retry_expert_reply

**重试专家回复**

重新撰写一条被中断或失败的专家回复。消耗额度（可能需要批准）。

- **Scopes:** `experts:use`
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `expert.retry`
- **Wraps:** `POST /api/expert-chats/:id/retry`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "chatId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    },
    "generateImage": {
      "type": "boolean"
    }
  },
  "required": [
    "chatId"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>

### use_expert_reply

**使用专家回复**

把一条已完成的专家回复转化为新项目、项目前提、大纲修订或 YouTube 文本：先提取，用户审阅后再应用。敏感（创建内容时可能需要批准）。

- **Scopes:** `experts:use`, `projects:create`, `projects:write`, `story:write` — per action, see description
- **Sensitivity:** spend (the most sensitive action; each call is classified by what it does)
- **Idempotent:** no
- **Annotations:** readOnly=false, destructive=false, idempotent=false, openWorld=false
- **Approval action keys:** `expert.extract`, `expert.apply_concept`, `expert.apply_premise`, `expert.apply_outline`, `expert.apply_youtube`
- **Wraps:** `POST /api/expert-messages/:id/extract`, `POST /api/expert-extractions/:id/apply`

<details><summary>Input schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "mode": {
      "type": "string",
      "enum": [
        "extract",
        "apply"
      ]
    },
    "action": {
      "type": "string",
      "enum": [
        "concept",
        "premise",
        "outline",
        "youtube"
      ]
    },
    "messageId": {
      "description": "extract: the expert's reply.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "jobId": {
      "description": "apply: the completed extraction job.",
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "data": {
      "description": "apply: an edited version of the job's result.data, checked against the same schema.",
      "type": "object",
      "propertyNames": {
        "type": "string"
      },
      "additionalProperties": {}
    },
    "again": {
      "default": false,
      "description": "apply: apply an extraction that was already applied, once more. Only when the user explicitly asks for it.",
      "type": "boolean"
    },
    "ai": {
      "type": "object",
      "properties": {
        "manual": {
          "description": "Paste mode: the job compiles its prompt and waits for your answer (get_manual_prompt). No spending.",
          "type": "boolean"
        },
        "credentialId": {
          "description": "One of the user's saved provider keys (ids from get_server_info).",
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        },
        "provider": {
          "description": "Use the user's first saved key for this provider kind.",
          "type": "string",
          "maxLength": 40
        },
        "model": {
          "description": "Model id; defaults to the provider's first model.",
          "type": "string",
          "maxLength": 200
        }
      }
    }
  },
  "required": [
    "mode",
    "action"
  ]
}
```

</details>

<details><summary>Output (<code>data</code>) schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": {}
}
```

</details>
