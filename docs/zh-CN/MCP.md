> 中文译本，对应英文原文 [docs/MCP.md](../MCP.md)。翻译可能滞后于英文原文。

# MCP：让 AI 智能体在你的项目上工作

OpenManga 提供 [模型上下文协议](https://modelcontextprotocol.io)（Model Context Protocol，MCP）端点，让 ChatGPT 以及其他支持 MCP 的智能体可以**以你的身份**读取和构建项目：创建项目、撰写并分析故事、规划章节、修正分镜、撰写并合成旁白，以及导出——包括在粘贴（手动）模式下跑完整条流水线，完全不需要服务商密钥。

智能体永远不会得到超出你允许范围的权限。每个连接都有自己的 scope（权限范围）、项目列表、创建项目的权限和审批模式，而且每次调用仍要经过 OpenManga 的正常检查（项目成员身份、预算、锁定版本、校验）。敏感操作可以在 Web 应用中等待你的批准。

- [端点与配置](#端点与配置)
- [连接 ChatGPT（OAuth）](#连接-chatgptoauth)
- [连接 Claude（OAuth）](#连接-claudeoauth)
- [其他智能体（个人访问令牌）](#其他智能体个人访问令牌)
- [本地与私有实例](#本地与私有实例)
- [Scope、项目与审批模式](#scope项目与审批模式)
- [审批](#审批)
- [工具](#工具)
- [异步任务与手动（粘贴）模式](#异步任务与手动粘贴模式)
- [花费与预算](#花费与预算)
- [结果与错误](#结果与错误)
- [安全说明](#安全说明)
- [示例会话](#示例会话)
- [故障排查](#故障排查)

由程序生成、始终最新的完整工具清单（schema、scope、敏感级别、封装的接口路由）以及全部 scope 见 [MCP_TOOLS](MCP_TOOLS.md)。

## 端点与配置

| | |
| --- | --- |
| 端点 | `https://<your host>/mcp`（Streamable HTTP，无状态） |
| 协议 | MCP 2026-07-28（按请求封装），同时通过 SDK 的无状态回退支持 2025 年的握手修订版（2025-11-25 及更早） |
| SDK | 官方 TypeScript SDK v2（`@modelcontextprotocol/server` 2.1.0） |
| 认证 | `Authorization: Bearer <token>`：OAuth 访问令牌（`om_mcp_at_…`）或个人访问令牌（`om_pat_…`） |
| OAuth 发现 | `/.well-known/oauth-protected-resource/mcp`（RFC 9728）与 `/.well-known/oauth-authorization-server`（RFC 8414）；直接访问不带前缀的路径也可以 |
| OAuth 端点 | `/oauth/authorize`、`/oauth/token`、`/oauth/register`（DCR）、`/oauth/revoke` |

MCP 运行在 API 进程内部，没有额外的服务。在常规部署中无需任何配置：所有 URL 都从 `API_PUBLIC_URL` 的 origin 推导。随附的 nginx 已经把 `/mcp`、`/oauth/` 和 `/.well-known/oauth-*` 路由到 API。

| 变量 | 默认值 | 含义 |
| --- | --- | --- |
| `MCP_ENABLED` | `true` | 完全关闭该端点（返回 404）。 |
| `MCP_PUBLIC_URL` | `<API origin>/mcp` | 令牌绑定的规范资源 URL。仅在智能体通过其他 URL 访问服务器时设置。 |
| `MCP_AUTH_ISSUER` | `<API origin>` | OAuth 签发者（作为 `iss` 返回）。 |
| `MCP_ALLOWED_HOSTS` | — | `/mcp` 额外接受的 `Host` 名称（逗号分隔）。公共 URL 的主机名和 localhost 始终允许；其他一律拒绝（DNS 重绑定防护）。 |
| `MCP_TOKEN_SECRET` | 派生 | 用于令牌指纹的密钥。留空时：从 `SESSION_SECRET` 以其自身的标签派生，因此绝不会是会话密钥。修改它会让所有智能体退出登录。 |
| `MCP_ACCESS_TOKEN_TTL_MINUTES` | `15` | OAuth 访问令牌有效期。 |
| `MCP_REFRESH_TOKEN_TTL_DAYS` | `30` | 刷新令牌有效期（每次使用都会轮换）。 |
| `MCP_AUTH_CODE_TTL_SECONDS` | `300` | 授权码有效期（一次性使用）。 |
| `MCP_APPROVAL_TTL_MINUTES` | `1440` | 被挂起的请求等待你多久后过期。 |
| `MCP_BULK_APPROVAL_THRESHOLD` | `25` | 涉及分镜数超过此值的改动视为敏感操作。 |
| `MCP_RATE_LIMIT_PER_MINUTE` | `750` | 每个连接每分钟对 `/mcp` 的请求数；超过时 `/mcp` 返回 HTTP 429 并带 `Retry-After: 60`。 |
| `MCP_CIMD_ALLOW_PRIVATE` | `false` | 仅用于开发：允许 OAuth 客户端 ID 文档位于私有地址上。 |

## 连接 ChatGPT（OAuth）

1. 在 ChatGPT 中添加自定义连接器（Developer mode → Apps & Connectors → Create；菜单名称会变——寻找 "custom connector" 或 "MCP server"），URL 填 `https://<your host>/mcp`，认证方式选 OAuth。
2. ChatGPT 从 401 质询中发现授权服务器，通过其 Client ID Metadata Document（`https://chatgpt.com/oauth/client.json`——也支持动态注册）表明身份，并在你的浏览器中打开 OpenManga 的授权页面。
3. 如果你尚未登录，会先出现 OpenManga 的常规登录页；你从不需要把密码输入 ChatGPT。
4. 同意页面会显示请求方是谁、它请求什么，并让你选择：授予哪些 scope（可以是子集）、所有项目还是选定项目、是否可以创建项目，以及 "Ask me first"（先问我）或 "Allow everything"（全部允许）。它还会明确说明，由服务商驱动的生成会消耗你自己的服务商额度。对于不请求任何 scope 的客户端，会提供全部 scope。
5. 允许后，你会带着一次性授权码被送回 ChatGPT；ChatGPT 用它（PKCE S256）换取一个 15 分钟有效的访问令牌和一个轮换的刷新令牌。

再次连接同一个客户端会更新现有连接（并注销其旧令牌），而不是创建重复连接。你可以随时在**代理访问**（Agent access）中撤销它。

当某次调用需要连接没有的 scope 时，错误中会附带一个提权（step-up）质询，客户端会把你送回同意页面去获取它。你在同意页面未勾选的 scope，或你在提权中拒绝的任一 scope，都会为该连接记为**已拒绝**（declined）：之后需要它的调用会收到 `scope_missing`，带 `details.declined` 和相应说明，并且不会产生新质询，因此智能体不再反复请求。代理访问会在连接上列出被拒绝的 scope；在那里授予它（Edit），或在之后的同意页面中勾选它，即可清除拒绝状态。

授权请求在到达时就被冻结：同意页面只通过 id 引用它，因此客户端、重定向 URI、PKCE 质询、资源和 state 都无法在浏览器中被更改。重定向 URI 必须与已注册的完全匹配；拒绝通配符，且重定向 URI 必须是 https（仅回环地址可用纯 http）。只支持公共客户端（无客户端密钥）。

## 连接 Claude（OAuth）

Claude 的连接方式相同：把 `https://<your host>/mcp` 添加为自定义连接器，在浏览器中登录 OpenManga，并在同意页面上选择它可执行的操作。Claude 的客户端元数据还列出了一个 OpenManga 从不签发的授权类型（`jwt-bearer`）；该类型会被忽略，因为客户端只需支持授权码流程。在**代理访问**中，无论由哪个客户端创建，OAuth 连接都标记为 "ChatGPT / OAuth"。

## 其他智能体（个人访问令牌）

**代理访问 → New access token** 会创建连接，可选内容与同意页面相同（scope、项目、创建权限、审批模式），外加一个过期时间。令牌（`om_pat_…`，256 位随机）只显示**一次**；数据库中只保存它的 HMAC。将其作为 `Authorization: Bearer om_pat_…` 用于任何支持 Streamable HTTP 的 MCP 客户端，例如：

```json
{
  "mcpServers": {
    "openmanga": {
      "type": "http",
      "url": "https://manga.example.com/mcp",
      "headers": { "Authorization": "Bearer om_pat_…" }
    }
  }
}
```

PAT 没有 OAuth 提权机制：缺少 scope 时返回结构化的 `scope_missing` 错误，你需要去代理访问中扩大该连接。

## 应用内的项目智能体

每个项目都有一个 **Agent** 页面：用文字描述的目标（"审计这个项目"、"修正重复的旁白但保留画面"、"完成花费低于 $3 的部分"）、可选预算，以及它用来思考的文本模型（你的某个密钥，或粘贴模式）。它和任何已连接的智能体一样，只是内置于应用中：

- **先规划。**智能体会写一份计划（`agent-plan`，schema 为 `AgentPlan`）：包含步骤、每步调用的工具、费用估算和风险。在你批准之前什么都不执行；**Revise the plan** 会连同要修改的内容把它退回。
- **同样的工具和审批。**每个步骤（`agent-step`，schema 为 `AgentStep`）选择一个 MCP 工具调用，或以一份总结结束。API 会像对待外部智能体一样，通过相同的 scope 门禁、项目检查和审批引擎运行该调用，身份是作为你的**应用内智能体**（In-app agent）连接（类型 `app`，在你第一次启动运行时创建，列在代理访问中）。它初始拥有全部 scope 和 `REQUIRE_APPROVAL`，因此任何花钱或改动的操作都会等待你，在运行页面上或在代理访问中；像任何连接一样在那里放宽。无论连接允许什么，一次运行都被限制在它自己的项目内，且永远不会获得 `create_project`、`duplicate_project`、`delete_project` 或 `list_projects`。被拒绝的步骤会被记录下来，智能体绕过它继续。
- **它能看到的。**每个步骤会收到目标、已批准的计划、工具目录（名称和简短描述）、计划中指明工具的输入 schema（它可以用 `describe_tools` 请求其他工具，这不产生费用），以及它此前调用及结果的历史（会被截短）。
- **限制。**运行在 25 次工具调用后停止；若有预算，一旦项目自运行开始以来花费达到该预算（包括它自身的思考），也会停止。项目预算依然照常生效。**Stop** 会取消一次运行。
- **思考也是任务。**每份计划和每个步骤都是一次文本任务（`agent_step`），与其他任务一样：记录用量，作为服务商批处理或粘贴模式运行（页面会链接到等待中的答案），并显示在 Generation 页面上。API 在运行页面被读取时以及每 10 秒的定时器上推进运行。

运行归其发起者所有：项目的其他成员看不到它们。路由为 `POST /api/projects/:projectId/agent-runs`、`GET /api/agent-runs/:id`、`POST /api/agent-runs/:id/plan`（`approve` 或带 `feedback` 的 `revise`）以及 `POST /api/agent-runs/:id/cancel`。这些路由无法从 MCP 访问：智能体不能启动另一个智能体。

## 本地与私有实例

对于公开的 ChatGPT 连接（以及任何分发的插件），实例需要一个稳定的**公网 HTTPS** URL：`/mcp`、`/oauth/*`、`/.well-known/oauth-*` 和 `/app/*`（同意页面和登录）。Cloudflare 隧道（`tunnel` compose 配置）或任何 HTTPS 反向代理都可以。如果智能体使用的主机名不是 `API_PUBLIC_URL` 的，请把 `MCP_PUBLIC_URL` 和 `MCP_AUTH_ISSUER` 设为该主机名（以及 `MCP_ALLOWED_HOSTS`）。

私有实例可以通过 ChatGPT 的 **Secure MCP Tunnel** 连接：MCP 流量和 OAuth 发现都走隧道。但授权页面不走隧道——你的浏览器会打开签发者 URL 下的 `/oauth/authorize` 和同意页面，ChatGPT 的服务器则在同处调用 `/oauth/token`。两者都必须能访问到它，否则即使发现流程成功，登录也会失败。（行为依据 OpenAI 当前文档；尚未针对本服务器实测。）

本地智能体（Claude Desktop、IDE 智能体、MCP Inspector、脚本）可以直接用 PAT 访问 `http://localhost:3480/mcp`；localhost 始终是允许的主机。

## Scope、项目与审批模式

scope 的形式为 `area:action`；完整的表格及每个 scope 解锁的工具见 [MCP_TOOLS → Scopes](MCP_TOOLS.md#scopes)。实际授予的集合是客户端请求的、实际存在的、以及你勾选的这三者的交集。收窄连接会在其**下一次**调用生效：令牌携带的是一份 scope 快照，但连接当前的设置始终优先。

**项目。**一个连接要么能看到你的*所有*项目（包括将来的），要么只能看到*选定*的项目。这叠加在正常成员身份之上，绝不是替代它：智能体只能接触你是成员的项目，而且与浏览器中的管理员不同，它没有管理员绕过。实体 id 会先解析到其所属项目（来自连接未获授权项目的分镜 id 会以 `project_not_granted` 拒绝，而来自你完全看不到的项目则返回 `not_found`）。允许创建项目的"选定项目"连接，会被授予它创建或复制的每一个项目。与你共享的项目在这里算作你的：*所有*包括它们，它们可以被*选定*，智能体在每个项目中按你的角色行事，因此观看者的智能体只能读，编辑者的智能体可以编辑并花费你的密钥。退出项目或被移除会立即终止智能体的访问，并把该项目从连接的选择中移除。

**审批模式。**

| 类别 | 示例 | ALLOW_ALL | REQUIRE_APPROVAL |
| --- | --- | --- | --- |
| read | list/get/search、schema、提示词预览、任务状态、就绪状态、用量 | 执行 | 执行 |
| write | 新的故事修订、草稿版本编辑、场景/分镜编辑、手动答案、手动模式文本任务 | 执行 | 执行 |
| sensitive-write | 应用故事分析、复制、切换当前版本、批准/锁定版本、参考图与分镜、将参考图设为主要、设置或切换项目风格、迁移分镜、激活画作、重新规划已规划的章节、重写现有旁白、页面文档替换、清除章节或项目上的文字、重新排版文字或取消超过批量阈值的批处理、导出、预算变更 | 执行 | **等待** |
| spend | 由服务商驱动的文本、图像生成、参考图生成、视觉检查、专家回复、云 TTS、上述操作的重试、批量生成、恢复批处理、启动/更新/继续生产运行 | 执行 | **等待** |
| delete | 移入回收站、永久删除、删除章节/页面/分镜/文字行/版本、导出和旁白音频 | 执行 | **等待** |

每次调用按它实际做的事情分类（例如 `run_chapter_plan` 在无页面的章节上配合 `ai.manual` 属于 write；配合服务商则属于 spend；配合 `replace` 覆盖现有页面则属于重新规划）。ALLOW_ALL 只跳过审批：预算、锁定、生命周期和校验仍然适用。

## 审批

被挂起的调用返回一个正常（非错误）结果：

```json
{
  "ok": true,
  "status": "pending_approval",
  "approval": {
    "approvalRequestId": "…",
    "action": "panel.generate",
    "projectId": "…",
    "summary": "Generate artwork for a panel (same_prompt) with openai; spends image-provider credits",
    "sensitivity": "spend",
    "estimatedCostUsd": null,
    "expiresAt": "2026-09-25T12:00:00.000Z",
    "pollAfterSeconds": 15,
    "approvalUrl": "https://manga.example.com/app/agents?tab=pending&request=…"
  },
  "requestId": "…"
}
```

在**代理访问 → Waiting for you** 中，你会看到连接、项目、操作、通俗语言总结、敏感级别、估算费用和保存的确切参数，并可以选择 **Approve**（批准）、**Deny**（拒绝，可附理由，理由会展示给智能体）、**Approve & always allow in this project**（批准并在此项目中始终允许）或 **Deny & always deny in this project**（拒绝并在此项目中始终拒绝）。记住的决定按 连接 + 项目 + 操作键（例如 `project.export`、`chapter.replan`、`generation.bulk`）存储；**Remembered decisions** 会列出它们以便翻转或删除。这些都无法通过 MCP 访问。

批准会**执行一次**保存的调用（双击也不会执行两次），执行前会重新检查用户和连接仍处于活动状态、scope 和项目仍被授予、且目标未变：目标的状态（id、status、`updatedAt`，或对批量生成而言是估算）在请求创建时已被指纹化，一旦有差异，请求会变为 `stale`，而不是用旧决定去执行新状态。未决定的请求在 `MCP_APPROVAL_TTL_MINUTES` 后过期；撤销连接会让其挂起的请求过期。

执行期间请求为 `approved`。如果进程在记录结果之前死亡，请求既不会被遗留，也不会被再次执行：经过十分钟租约后它变为 `execution_unknown`，因为副作用可能已经发生。系统会告知智能体在再次提议该操作前重新读取目标。（真正持久化的恰好一次执行需要底层变更自身携带幂等标识；这尚未实现。）

智能体通过 `get_approval_request` 轮询（只能查自己的请求）：`pending`、`approved`（正在执行）、`executed`（带原工具保存的结果）、`denied`、`expired`、`stale`、`failed` 或 `execution_unknown`。同一次相同调用只会有唯一一个请求等待——重试，即使同时发生，也返回同一请求——并且 `idempotencyKey` 会被透传，因此批准后的重试会返回已执行的结果。

## 工具

七十六个任务型工具，按领域分组；带 schema 的完整目录见 [MCP_TOOLS](MCP_TOOLS.md)。这里刻意不提供通用的"调用任意端点"工具。

连接能看到什么取决于它自身。个人访问令牌只列出它始终可以调用的工具（只有 `:read` scope 的令牌大约看到 35 个）；列表之外的工具也无法调用。OAuth 连接能看到所有工具，因为其 scope 可以通过提权增长，而客户端只有在看到需要某个 scope 的工具时才会请求该 scope。`create_project` 和 `duplicate_project` 对任何不允许创建项目的连接隐藏。

| 领域 | 工具 |
| --- | --- |
| System | `get_server_info`、`get_answer_schema`、`describe_api`、`get_approval_request` |
| Projects | `list_projects`、`get_project`、`prompt_lab`、`create_project`、`update_project`、`set_project_status`、`delete_project`、`duplicate_project`、`search_project`、`get_project_checks`、`get_project_usage`、`get_youtube_stats`（已关联视频的计数器、总计和前 48 小时曲线，或单个视频的每日历史；连接频道和关联视频在应用中进行） |
| Story | `get_story`、`get_story_revision`、`save_story_revision`、`run_story_analysis`、`get_story_analysis`、`edit_story_analysis`、`apply_story_analysis`、`run_story_rewrite`、`get_story_coverage`、`run_story_coverage` |
| Story bible | `get_story_bible`（带 `chapterId` 时，返回该章节的规划和旁白所获得的内容）、`manage_story_bible`（事实和角色状态）、`run_bible_extraction`、`apply_bible_extraction`、`get_timeline`、`manage_timeline`、`run_timeline_extraction`、`apply_timeline_extraction`、`run_continuity_check`（先估算，再 `confirm`）、`get_continuity_report` |
| Cast, world, style | `list_library`、`get_library_item`、`create_library_item`、`update_library_item`、`manage_library_version`、`manage_character_details`、`migrate_character_panels`、`manage_references`、`manage_location_states`、`manage_reference_board`、`project_style` |
| Chapters | `list_chapters`、`get_chapter`、`translate_lettering`、`manage_chapter`、`run_chapter_plan`、`manage_scene`、`list_chapter_panels` |
| Pages and panels | `get_page`、`manage_page`、`manage_lettering`、`get_panel`、`update_panel`、`manage_panel_outfits`、`get_panel_prompt`、`prepare_page_prompts`、`generate_panel`、`coverage_sheet`、`panel_image_tools`、`find_duplicates`、`compare_models`、`manage_panel_artwork`、`run_panel_check`、`manage_panel` |
| Images | `get_image`：图片本身（分镜画作、排字后的页面、参考图、任何项目图片），以 MCP 图像内容返回，`thumbnail`（384 px）、`preview`（1024 px，默认）或 `large`（2048 px；排字后的页面上限为 1600 px）。回收站中的图片会被拒绝。`manage_assets`：列出项目资源或其回收站，移入回收站、恢复和永久删除 |
| Jobs | `list_jobs`、`get_job`、`get_manual_prompt`、`submit_manual_answer`、`control_job`、`estimate_bulk_generation`、`run_bulk_generation`、`manage_batch`、`generate_cover` |
| Narration | `get_chapter_narration`、`get_narration_status`、`edit_narration`、`run_narration_generation`、`synthesize_narration`、`delete_narration_audio`、`run_narration_lint`、`get_narration_qa`、`update_narration_finding`、`propose_narration_fix`、`apply_narration_fix`、`get_timing`、`apply_timing_fix`、`retime_narration`（时间轴处理） |
| Exports | `create_export`、`edit_video`、`suggest_shorts`、`suggest_repurpose`、`write_social_copy`、`list_exports`、`delete_exports` |
| Production runs | `get_staleness`（哪些内容过期了，从故事到视频）、`start_production_run`、`update_production`（仅过期的步骤）、`get_production_run`、`continue_production_run`、`cancel_production_run`、`keep_stale_chapter`（保留某章节基于此后已变更文本制作的计划或旁白）、`keep_publishing_text`（保留被标记为可能过期的 YouTube 文本或缩略图标题）、`get_project_health`（可以发布，或阻塞问题及各自在哪里修复） |
| Experts | `list_experts`、`manage_expert_chat`、`send_expert_message`、`answer_expert_reply`、`retry_expert_reply`、`use_expert_reply`（从回复中提取概念、前提、大纲或 YouTube 文本，然后应用；应用是敏感操作） |

未暴露（仅限 UI/REST）：multipart 上传（项目导入、自有画作、蒙版、自有参考图、专家图片附件）、蒙版编辑（需要上传蒙版）、账户、管理后台、服务商密钥，以及管理连接、审批和规则。

某些生产功能只能通过现有工具的 schema 触及。`create_export` 原样接受 REST 导出请求体，因此它接受 `youtube_package` 类型、`pageIds` 页面选择、`video.framing: "scroll"` 以及局部渲染的 `video.maxDurationMs`（其描述提到了 YouTube package；其余在其 schema 中）。`create_project` 接受生产 `preset` 键或来自 `list_channel_profiles` 的 `profileId`，而 `update_project` 可编辑 `settings.targetRuntime`、`referencePolicy`、`batchPolicy` 以及已保存的 `youtubePackage` 文本。没有工具直接调用这些较新的路由：写入 YouTube package 文本（`POST /api/projects/:projectId/youtube-package`）、一次性检查所有分镜（`POST /api/projects/:projectId/checks`）、运行时长报告、生产预设列表、保存或删除项目模板，以及编辑或重新应用频道配置，都仅限 UI/REST；`run_bulk_generation` 的 `references` scope 覆盖地点和道具，但不覆盖角色。从应用中以粘贴模式启动的 YouTube package 文本任务，仍可像任何挂起任务一样用 `get_manual_prompt` / `submit_manual_answer` 作答。

载荷是有界的：列表分页（默认 25，最大 100），章节分镜以摘要形式列出，故事文本按 50,000 字符分块读取，章节的源文摘录除非明确要求否则会被截断，提示词只能来自 `get_manual_prompt` / `get_panel_prompt`，OpenAPI 描述仅针对匹配的操作提供，答案 schema 一次一个。一个 2 小时的项目要一章一章地处理。

`idempotencyKey`（可选，用于会创建对象或启动任务的工具）会在任何事情发生前被原子地占用，因此带同一个键的多次调用——串行或同时——只有一次会生效。24 小时内，同一个键加相同参数会返回那次调用的结果（或其挂起的审批）；参数不同则为 `idempotency_conflict`；第一次调用仍在运行时为 `operation_in_progress`（稍后重试）；如果第一次调用在记录结果前被中断，则为 `execution_unknown`（重新读取目标；如仍需要请使用新键）。失败的调用会释放其键，因此修正后的重试可以复用它。

## 异步任务与手动（粘贴）模式

启动 AI 工作的工具会立即返回任务（`status: queued`）；实际工作由 OpenManga 自己的任务系统完成。每隔几秒用 `get_job` 轮询——不要用紧密循环。`awaiting_input` 表示手动任务在等待答案；`completed`、`failed` 和 `cancelled` 是最终状态。

手动模式是一等公民。给任何文本操作传入 `ai: { "manual": true }`（故事分析和重写、章节规划、提示词准备、旁白撰写、分镜检查、专家回复）。任务会编译出与服务商将获得的完全相同的提示词，然后挂起。然后：

1. `get_manual_prompt` —— 提示词、**这个**问题的答案格式（带注释的接口）、一个有效示例、已给出多少答案、上一次校验错误，以及问题所涉及的图片（以 MCP 图像内容返回，预览尺寸，最多四张）。
2. 写出一个符合要求的 JSON 对象，然后调用 `submit_manual_answer`。
3. `get_job`：`completed`，或再次 `awaiting_input` —— 要么是下一个问题（章节规划先问一个 `ChapterOutline`，然后每个场景一个 `ScenePages`），要么是同一个问题附带 `lastError`（答案被拒绝时）。只修正错误指出的地方。绝不使用服务商来修复粘贴的答案。

`get_answer_schema` 从运行版本的自身 schema 返回任意一种格式（`StoryAnalysis`、`StoryRewrite`、`ChapterOutline`、`ScenePages`、`PanelPromptDraft`、`NarrationDraft`、`ImageDescription`、`PanelCheck`、`YoutubePackage`），因此客户端应优先采用：用户提供的 schema > 本服务器返回的 schema > 客户端内置的 schema。

## 花费与预算

服务商密钥绝不会通过 MCP 暴露；`get_server_info` 只按 id 和类型列出用户已保存的密钥，而 `ai` 参数要么指明一个（`credentialId`），要么指明一种服务商类型（该用户该类型的第一个密钥）。两者都不给时，服务器的默认设置生效，在常规安装中为 `credentials_required`。

批量图像生成是两个工具：`estimate_bulk_generation`（数量、跳过项、估算美元、服务商/模型、预算、预检、凭据就绪状态，以及一个 `estimateToken`）和需要该令牌的 `run_bulk_generation`。运行时会先重新估算；如果数量、价格、服务商或模型变了，它会以 `estimate_changed` 拒绝并给出新的估算。在 REQUIRE_APPROVAL 下，挂起的请求携带该估算，批准时会再次重新估算（有变化则变为 stale）。`MAX_BULK_PANELS`（500）仍然适用。

预算绝不会被静默绕过：`402 budget_exceeded` 会作为错误返回。`run_bulk_generation` 上的 `allowOverBudget: true` 仅用于用户的明确选择；它有自己独立的操作键（`generation.bulk_over_budget`），因此记住"允许批量生成"并不会同时允许超预算。

## 结果与错误

成功：`{ ok: true, status: "completed", data, requestId, links? }` —— `links` 是指向应用内的深链（项目、章节、页面、分镜、任务、导出、审批）。同样的 JSON 也会作为文本发送给不读取结构化内容的客户端。

错误是带 `isError: true` 的工具结果，形如 `{ ok: false, error: { code, message, status, details?, requestId, retryAfterSeconds? } }`，沿用 OpenManga 自身的错误码：

| 状态 | 错误码 | 含义 |
| --- | --- | --- |
| 400 | `bad_request` | 请求格式错误；`details` 说明具体问题。 |
| 401 | — | 不是工具错误：`/mcp` 返回 HTTP 401 并带 `WWW-Authenticate: Bearer resource_metadata="…"`（令牌错误或过期时还带 `error="invalid_token"`），以便客户端重新登录。 |
| 402 | `budget_exceeded` | 将超出项目预算。 |
| 403 | `scope_missing` | 连接缺少某个 scope。对 OAuth 连接，结果会携带 `_meta["mcp/www_authenticate"]`，其中是 `insufficient_scope` 质询，列出需要请求的 scope；除非用户已经拒绝了其中之一：此时 `details.declined` 指明它，且不提供质询。 |
| 403 | `project_not_granted`、`forbidden`、`approval_denied_by_rule` | 项目未授予此连接；不允许（例如创建项目）；用户在此处始终拒绝该操作。 |
| 404 | `not_found` | 不存在，或位于你看不到的项目中（从不区分）。 |
| 409 | `conflict`、`idempotency_conflict`、`estimate_changed`、`operation_in_progress`、`execution_unknown` | 版本已锁定/已批准、生命周期状态不对、任务不在预期状态、键被复用、估算过期、同一个键仍在运行、调用被中断且结果未知。 |
| 422 | `validation_error`、`credentials_required`、`provider_*` | 输入校验失败（附详情）、无可用密钥、服务商拒绝。 |
| 429 | `rate_limited` | 某路由自身的限流，带 `retryAfterSeconds`。超过 `MCP_RATE_LIMIT_PER_MINUTE` 不是工具错误：`/mcp` 本身返回 HTTP 429 并带 `Retry-After: 60`。 |
| 5xx | `internal_error`、`provider_*` | 已脱敏；绝不会是堆栈跟踪或服务商原始响应。 |

## 安全说明

- 工具在进程内调用 OpenManga 自身的路由处理器，运行在从不公开挂载的私有路由器上，以连接用户的身份，并在共享访问检查中应用其项目限制。账户、管理后台、开发邮箱和服务商密钥路由在该路由器上一律拒绝，即使有工具请求。
- `/mcp` 只接受 Bearer 令牌（绝不接受浏览器会话），因此不需要 CSRF；同意、审批和连接管理是 `/api/agents` 下的普通会话 + CSRF 端点。
- 令牌、授权码和 PAT 都是不透明的，仅以 HMAC 存储，绝不写日志或写入审计元数据。访问令牌绑定到客户端、连接、资源、scope 和过期时间。被禁用的用户或被撤销的连接会在下一次调用时失效。修改或重置密码会终止该账户的所有令牌（个人令牌、OAuth 访问令牌和刷新令牌）；连接仍然保留，重新登录或重新获取令牌即可。
- 刷新令牌会轮换；使用已用过的刷新令牌会撤销整个令牌族及其访问令牌，并记录 `oauth.refresh_reuse`。使用已用过的授权码会撤销它产生的一切。
- Client ID Metadata Document 仅通过 HTTPS 获取，且仅从公共地址获取（每个解析出的地址都会被检查），连接会固定到已检查的地址——TLS 仍按主机名校验证书——因此重绑定的 DNS 服务器无法在检查和获取之间切换地址。不允许重定向，64 KB 上限，5 秒超时，每天重新获取。文档的 `client_id` 必须等于其自身 URL，停止通过校验的文档会使客户端变为未知，而不是让旧授权继续有效。
- OAuth 端点按 IP 限流：`/oauth/register` 每小时 20 次，`/oauth/authorize`、`/oauth/token` 和 `/oauth/revoke` 各每分钟 60 次。
- 审计：每次变更照常记录，`service_id` 已设置，且 `metadata.via` = 连接名（"*connection* via *user*"）。安全事件：`oauth.authorize`、`oauth.reauthorize`、`oauth.scopes_declined`、`oauth.refresh_reuse`、`oauth.code_reuse`、`mcp.pat_created`、`mcp.pat_revoked`、`mcp.connection_revoked`、`mcp.connection_updated`、`mcp.approval_requested/approved/denied/executed/stale`、`mcp.scope_denied`、`mcp.project_denied`、`mcp.rule_changed/deleted`，以及 `project.delete_permanent`。
- DNS 重绑定：`/mcp` 只应答允许的 `Host` 名称，并拒绝除本应用和 ChatGPT 之外的浏览器 `Origin`。

## 示例会话

调用以 `tool(arguments) → result` 形式展示，结果经过裁剪。

### A. 在粘贴模式下从故事创建新项目（无服务商密钥）

```text
get_server_info() → { connection: { approvalMode: "ALLOW_ALL", allowProjectCreate: true }, ai: { savedKeys: [] } }
create_project({ title: "The Lamp at Vell", format: "comic" }) → { project: { id: "p1" } }
save_story_revision({ projectId: "p1", content: "Ines repairs lighthouses…" }) → { revision: { id: "r1" } }
run_story_analysis({ revisionId: "r1", ai: { manual: true } }) → { analysis: { id: "a1" }, job: { id: "j1", status: "queued" } }
get_job({ jobId: "j1" }) → { job: { status: "awaiting_input", next: "Call get_manual_prompt, then submit_manual_answer." } }
get_manual_prompt({ jobId: "j1" }) → { format: { name: "StoryAnalysis", interface: "interface StoryAnalysis { … }" }, example: "{…}", awaitingAnswer: true }
submit_manual_answer({ jobId: "j1", answer: { title: "The Lamp at Vell", characters: [ … ], chapters: [ … ] } }) → { accepted: true }
get_job({ jobId: "j1" }) → { job: { status: "completed" } }
apply_story_analysis({ analysisId: "a1" }) → { created: { characters: 2, locations: 1, props: 1, chapters: 3, renamed: 0 } }
list_chapters({ projectId: "p1" }) → { chapters: [ { id: "c1", title: "The Lamp", stats: { pages: 0 } }, … ] }
run_chapter_plan({ chapterId: "c1", ai: { manual: true } }) → { job: { id: "j2" } }
get_manual_prompt({ jobId: "j2" }) → { format: { name: "ChapterOutline" }, answered: 0 }
submit_manual_answer({ jobId: "j2", answer: { scenes: [ … 3 scenes … ] } })
get_manual_prompt({ jobId: "j2" }) → { format: { name: "ScenePages" }, answered: 1 }      // scene 1
submit_manual_answer({ jobId: "j2", answer: { pages: [ … ] } })
get_manual_prompt({ jobId: "j2" }) → { format: { name: "ScenePages" }, answered: 2 }      // scene 2
submit_manual_answer({ jobId: "j2", answer: { pages: [ … ] } })
…                                                                                         // scene 3
get_job({ jobId: "j2" }) → { job: { status: "completed" } }
list_chapter_panels({ chapterId: "c1", limit: 25 }) → { items: [ … ], total: 18, nextOffset: null }
prepare_page_prompts({ pageId: "pg1", ai: { manual: true } }) → { job: { id: "j3" } }   // optional; answer a PanelPromptDraft the same way
run_narration_generation({ chapterId: "c1", ai: { manual: true } }) → { job: { id: "j4" } }
get_manual_prompt({ jobId: "j4" }) → { format: { name: "NarrationDraft" } }
submit_manual_answer({ jobId: "j4", answer: { lines: [ … ] } })
synthesize_narration({ chapterId: "c1" }) → { … audio jobs … }                           // local voice: free
```

### B. 在 REQUIRE_APPROVAL 下修正分镜

```text
list_chapter_panels({ chapterId: "c1" }) → { items: [ { id: "pn7", review: { reason: "headcount" } }, … ] }
get_panel({ panelId: "pn7" }) → { panel: { storyBeat: "Ines alone at the lamp", characterVersionIds: ["v-ines", "v-tomas"] }, specs: [ … ] }
update_panel({ panelId: "pn7", characterVersionIds: ["v-ines"], storyBeat: "Ines alone at the lamp, 3 a.m." })
  → { status: "completed" }                                                               // ordinary write: runs
generate_panel({ panelId: "pn7", ai: { credentialId: "k-openai" }, idempotencyKey: "fix-pn7-1" })
  → { status: "pending_approval", approval: { approvalRequestId: "ar1", sensitivity: "spend",
      summary: "Generate artwork for a panel (same_prompt) …; spends image-provider credits", approvalUrl: "…/app/agents?tab=pending&request=ar1" } }
   // the agent tells the user: "Regenerating panel 7 needs your approval: <approvalUrl>"
get_approval_request({ approvalRequestId: "ar1" }) → { status: "pending", pollAfterSeconds: 15 }
   // the user clicks Approve; the server re-checks the panel is unchanged and runs the stored call once
get_approval_request({ approvalRequestId: "ar1" }) → { status: "executed", result: { data: { job: { id: "j9", status: "queued" } } },
                                                       next: "The action ran. Continue from `result`; do not call the original tool again." }
get_job({ jobId: "j9" }) → { job: { status: "processing" } } … → { job: { status: "completed" } }
```

### C. 被拒绝，并被记住

```text
set_project_status({ projectId: "p1", action: "trash" })
  → { status: "pending_approval", approval: { approvalRequestId: "ar2", action: "project.trash", sensitivity: "delete" } }
   // the user chooses "Deny & always deny in this project", reason "keep it"
get_approval_request({ approvalRequestId: "ar2" }) → { status: "denied", decisionReason: "keep it",
                                                       next: "The user denied this. Respect it and do not retry the same action." }
set_project_status({ projectId: "p1", action: "trash" })   // later, same connection, project and action
  → isError: { code: "approval_denied_by_rule", status: 403 }                             // at once; no new request is created
```

用户可以在**代理访问 → Remembered decisions** 中把规则翻转为"始终允许"或删除它。这三个流程由 `tests/integration/mcp.test.ts` 覆盖。

## 故障排查

| 症状 | 原因 |
| --- | --- |
| `/mcp` 返回 403 `Invalid Host header`（或 `Missing Host header`） | 请求的 `Host` 不是 API 的公开主机名；把它加入 `MCP_ALLOWED_HOSTS` 或设置 `MCP_PUBLIC_URL`。 |
| ChatGPT 说服务器没有 OAuth | `/.well-known/…` 没有到达 API（代理配置问题），或 `MCP_ENABLED=false`。 |
| 同意页面说请求不再有效 | 授权请求存活 10 分钟且只能应答一次；请从客户端重新开始连接。 |
| authorize/token 返回 `invalid_scope` | 请求的 scope 不存在，或刷新请求的 scope 超出原始授权（刷新只能收窄范围）。 |
| authorize/token 返回 `invalid_target` | 客户端的 `resource` 不是规范的 `MCP_PUBLIC_URL`（检查 scheme、主机名，且没有尾部路径）。 |
| `invalid_grant` "Refresh token already used" | 刷新令牌被重放（或两个客户端共享了它）；出于安全考虑授权已撤销。请重新连接。 |
| 每次写入都返回 `scope_missing` | 该连接只被授予了读取 scope；在代理访问中扩大它（OAuth 客户端也可以重新同意）。 |
| `scope_missing` 带 `details.declined`，且客户端不再请求 | 你在同意页面上拒绝了该 scope；在代理访问 → Edit 中授予它。 |
| `project_not_granted` | 这是一个"选定项目"连接；在代理访问 → Edit 中添加该项目。 |
| `pending_approval` 之后毫无动静 | 需要有人在代理访问 → Waiting for you 中做决定；请求在 `MCP_APPROVAL_TTL_MINUTES` 后过期。 |
| `credentials_required` | 未指明服务商密钥：文本请用 `ai: { manual: true }`，或在 Account → AI providers 中添加密钥。 |
