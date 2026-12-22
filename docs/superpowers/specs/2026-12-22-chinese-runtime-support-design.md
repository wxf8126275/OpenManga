# 全链路中文支持设计（Chinese support for residual text）

日期：2026-12-22 · 状态：待批准

## 目标

在现有 Web 中英词典（`apps/web/src/i18n`，3430 个 key 已对齐）之外，补齐五类仍未中文化的残余内容，并保持英文行为不变：

1. 前端 `apps/web` 中绕过 `t()/tr()` 的硬编码英文 UI 文案
2. API / Worker / 邮件 / MCP / CLI 返回给用户的英文消息
3. AI 提示词模板、Schema 描述与 MCP 工具说明
4. 导出产物内的固定英文标签（PSD 图层、PDF 目录、视频章节标题等）
5. 项目文档（README、AGENTS、CONTRIBUTING、SECURITY、`docs/**`）

## 非目标

- 不翻译用户内容、AI 生成内容、品牌名（OpenManga/YouTube/TikTok 等）、技术标识（UUID、URL、模型名、命令、日志、JSON）、行业标准标签（ComicInfo.xml 标签）。
- 不改写既有英文界面默认行为；Playwright E2E 仍固定 `en-US`。
- 不重写历史 prompt 版本的英文 body（版本不可变）；只新增中文版本。
- 不翻译 `CHANGELOG.md` 的历史条目（保留原文，顶部说明中文文档入口）。

## 已选方案

- **A（已选）运行时中英双语**：界面语言决定 UI 与服务端消息语言；项目语言决定 prompt 与导出标签语言；英文文档保留，新增中文伴随文档。
- B（中文优先直接替换）：实现简单但英文界面会看到中文服务端内容，弃。
- C（仅前端映射）：无法覆盖第 3、4 类，弃。

## 设计

### 1. 前端残留文案

- 把扫描到的 ~111 处硬编码英文全部抽入 `en.ts` / `zh.ts` 新 key（Admin、YouTube、Agents、ChannelProfiles、Dashboard、Exports、Vision、Cast、NewProjectWizard 及各页 placeholder/aria-label）。
- 数组/表格式文案（YouTube 指标与流量来源、Admin 表头与用量列、格式提示三元分支）改为 key 列表或 `labels.ts` 共享标签表。
- 修复 `scripts/i18n-audit.ts` 盲区：增加对 `label: "..."`、数组字面量、三元 branches、`text("key","Label")` 类 helper、单字文本的检测；必要时调整 allowlist。
- `en.ts` / `zh.ts` 键集合、占位符、单复数结构继续保持一致，由现有 `i18n.test.ts` 校验。

### 2. 服务端消息（API / Worker / 邮件 / MCP / CLI）

- 在 `packages/domain/src/server-messages.ts` 新增共享消息目录（通过 `@openmanga/domain` 与 `@openmanga/domain/browser` 导出）：
  - `localizeServerMessage(message, lang)`：按英文原文精确匹配或模板匹配（如 `${what} not found`）返回中文；未命中回退英文。
  - 覆盖 API 错误、Worker `failureReason`/`InputError`/`UnrecoverableError`、邀请邮件、MCP 错误/审批消息、CLI 输出中的固定文案。
- **API**：
  - 中间件从 `X-OM-Lang`（前端发送）或 `Accept-Language` 解析 `lang`（`zh`/`en`，默认 `en`）。
  - `handleError` 对所有 `ApiError` / `BudgetReservationError` / `AuthError` / `PlanningError` / `SnapshotError` / `ProviderError` / `ZodError` 的 `message` 调用 `localizeServerMessage`；Zod issues 的常见 message 按目录翻译，未知回退英文。
  - 路由中直接返回 `{ error: { message } }` 的路径统一经 `localizeServerMessage`。
- **前端**：`api/client.ts` 的 `fetch` 附带 `X-OM-Lang: currentLang()`；`errorMessage()` 对历史/未翻译消息再调用 `localizeServerMessage(message, currentLang())` 兜底。
- **Worker**：数据库中的 `failureReason` 保持英文稳定存储（不依赖 job 语言，也不改历史数据）；前端所有渲染 `failureReason` 的位置（toasts、ErrorBox、列表行等）改为通过 `localizeServerMessage(..., currentLang())` 显示中文。
- **邮件**：项目邀请邮件按触发请求的 `lang` 选择中英文主题与正文；其他邮件同样处理。
- **MCP**：按请求 `Accept-Language` / `X-OM-Lang` 本地化静态错误与审批消息；工具名与参数结构不变。
- **CLI**：按 `OM_LANG` / `LANG` 选择中文或英文输出；文档说明 `OM_LANG=zh`。

### 3. 提示词、Schema 描述、MCP 工具说明

- **模板版本策略**（遵守"改提示词必须升版本"不变量）：
  - 中文模板与英文模板共用 `name`，新增递增 `version`，并在模板对象上增加 `locale?: "zh"` 元数据（仅注册表内使用，不写 DB）。
  - 英文活跃版本 body 不变、不改 hash；中文版本作为新版本注册进 `TEXT_TEMPLATES` / `IMAGE_TEMPLATES`，用 `UPDATE_TEMPLATE_HASHES=1 bun test packages/prompts` 固化 hash。
  - 只翻译当前活跃模板（story analysis、page/shot/strip planning 及 outline/page 两阶段、panel prompts、narration、panel check、rewrite、ad script、retime、video edit、social copy、youtube package、bible/timeline、lettering translate、continuity、narration lint/fix、story coverage、image describe；图像模板 character/location/prop/style reference、panel generation、coverage sheet、panel edit、cover、thumbnail、panel clip）。海量历史版本保持英文不翻译。
  - 新增 `pickTemplate(enTemplate, zhTemplate, language)` 帮助函数：`language` 以 `zh` 开头选中文版，否则英文版；`project.language` 已知的 job 用它，无项目的全局 prompt（如 json repair）默认英文。
  - Prompt Lab：`builtIn()` 与预览按项目语言选择对应 locale 的最新版本；`prompt_overrides` 仍按原 `name` 生效，中英文模板共享同一 override。
- **Schema 描述**：`schemaInstructionsZh` 在 `z.toJSONSchema(...)` 后递归替换 JSON Schema 中的 `description` 字段为中文（新增英文→中文描述映射表；缺失回退英文）。英文模板继续用 `schemaInstructions`。
- **MCP 工具说明**：工具注册表新增可选 `descriptionZh`，按请求语言选择；`scripts/mcp-docs.ts` 同时生成 `docs/MCP_TOOLS.md`（英文）与 `docs/zh-CN/MCP_TOOLS.md`（中文）。
- 新增测试：中文模板存在且带 `locale: "zh"`、中文模板 `build()` 产出中文 system/messages、`pickTemplate` 选择逻辑、英文模板与既有测试不变。

### 4. 导出产物标签

- 在 `packages/domain` 或 `packages/services` 增加导出文案包（与项目语言对应）：PSD 图层名（`Background`、`Panels`、`Guide`、`Art`、`Dialogue` 等）、PDF/打印目录页标题（`Contents`）、视频章节标题（`Chapter N: …` / `Chapter`）、发布默认标题（`Untitled`）。
- 调用点读取项目 `language`（`packages/services/src/planner.ts`、`apps/worker/src/lib/layers.ts`、`print.ts`、`export.ts`、`zernio.ts`）选择中英文；用户/项目自己的标题、对白、旁白原样输出。
- ComicInfo.xml 等标准 schema 标签保持英文。
- 增加中英文标签单测与导出相关断言。

### 5. 文档

- 新增中文伴随文档：
  - `README.zh-CN.md`、`AGENTS.zh-CN.md`、`CONTRIBUTING.zh-CN.md`、`SECURITY.zh-CN.md`
  - `docs/zh-CN/*.md` 与 `docs/*.md` 对应的全部中文版（`ARCHITECTURE`、`AI_PIPELINE`、`DATA_MODEL`、`EXTENDING`、`PROMPT_SYSTEM`、`DEPLOYMENT`、`TESTING`、`MCP`、`STORAGE`、`AUTH`、`COSTS`、`PRINT`、`AI_VIDEO`、`VIDEO_PROVIDERS`、`VIDEO_EXPORT_REFERENCE`、`IMAGE_REFERENCES`、`REQUIREMENTS`、`WITHOUT_API_KEYS`、`SERIES`、`ROADMAP`、`ANSWER_FORMATS`、`MCP_TOOLS`）
- 英文文档顶部/README 增加中文文档入口链接；中文文档标注对应英文原文路径。
- 生成型文档通过脚本输出（`mcp-docs.ts`、`answer-formats.ts`）。
- `apps/web/index.html` 静态 `lang` 保持运行时由 `applyDocumentLang` 修正；补充中文页面标题说明。

## 已做的实现裁决

- **内置专家与项目 Agent 提示词**：保持上一提交（`6b55964`）的中文版本，不恢复英文专家/agent 提示词；它们已满足中文支持，不属于本次回退范围。
- **非错误类确定性文案**：`TargetIssue.message`、`PrintIssue.message`、timing/readiness 等 API 返回并在 UI 展示的固定文案纳入共享消息目录，由 Web 渲染时翻译；未知或动态拼接内容回退英文。QA findings、AI 生成文本等用户/AI 内容仍按项目语言由模型输出。
- **手动回答指南（`answer-docs.ts` / `ANSWER_FORMATS`）**：英文源保留，新增中文对照映射供 in-app 手动回答指南与 `docs/zh-CN/ANSWER_FORMATS.md` 使用；同时修正 `schemaFromPrompt` 以同时识别英文和中文模板的 JSON schema 提示语。
- **MCP 范围**：本地化工具描述、`SERVER_INSTRUCTIONS`、静态错误/审批消息（按请求语言）；工具输入参数的 Zod schema 字段描述本期保留英文。
- **CLI 范围**：只本地化面向用户的 `bun admin:create` 与 `bun db:seed`；开发/构建脚本（`smoke.ts`、`i18n-audit.ts`、`mcp-docs.ts` 等）保持英文。
- **`failureReason` 在 API/MCP 响应中**：数据库仍存英文；Web UI 渲染时统一翻译。MCP/API 返回的 `failureReason` 本期不做响应侧改写（保持稳定、可检索），静态错误消息除外。

## 测试与验收

- `bun test packages apps/api apps/worker apps/web`
- `bunx tsc -p tsconfig.json --noEmit && bunx tsc -p apps/web/tsconfig.json --noEmit`
- `bunx biome check .`
- `bun scripts/i18n-audit.ts` 通过（0 未处理候选）
- `bun run --filter @openmanga/web build`
- 新增单测：共享消息目录中英文命中/回退、前端词典一致性、中文 prompt 版本与 hash、导出中文标签、MCP docs 双语生成。

## 分阶段实施顺序

1. 前端残留文案 + 审计脚本修复
2. 共享消息目录 + API/Worker/邮件/MCP/CLI 本地化
3. 提示词中文版本 + Schema 描述 + MCP 工具说明
4. 导出产物中文标签
5. 中文文档与入口链接
