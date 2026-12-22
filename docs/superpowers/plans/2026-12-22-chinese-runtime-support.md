# 全链路中文支持 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 OpenManga 的残余文本补齐中文支持：前端硬编码文案、服务端/Worker/MCP/邮件/CLI 消息、AI 提示词与 Schema、导出产物标签、以及项目文档。

**Architecture:** 前端继续用 `apps/web/src/i18n` 词典；服务端新增共享消息目录 `packages/domain/src/server-messages.ts`，API 按请求头 `X-OM-Lang`/`Accept-Language` 本地化错误，Web 在渲染时兜底翻译 `failureReason` 等服务端字符串；提示词与图像模板通过新增 `locale: "zh"` 且版本递增的中文版本实现，按项目语言选择；导出标签按项目语言选择；文档新增中文伴随文件。

**Tech Stack:** Bun workspace、TypeScript strict、Hono、React + Vite、Zod、Drizzle、bun:test、Biome。

**Spec:** `docs/superpowers/specs/2026-12-22-chinese-runtime-support-design.md`

## Global Constraints

- 仅用 Bun：测试 `bun test packages apps/api apps/worker apps/web`；类型检查 `bunx tsc -p tsconfig.json --noEmit && bunx tsc -p apps/web/tsconfig.json --noEmit`；lint `bunx biome check .`；Web 构建 `bun run --filter @openmanga/web build`。
- `en.ts` 与 `zh.ts` 的 key、占位符、单复数结构必须一致。
- 已发布提示词版本不可修改；任何提示词变化必须新增版本并用 `UPDATE_TEMPLATE_HASHES=1 bun test packages/prompts` 固化 hash。
- 英文界面默认行为与 E2E 选择器保持不变（Playwright 固定 `en-US`）。
- 用户内容、AI 生成内容、品牌名、技术标识、ComicInfo.xml 标准标签不翻译。
- 不提交 git，除非用户明确要求。
- 未知/动态消息一律回退英文，不得抛错。

## Review Focus

- 中文 API 请求的 Zod 校验错误：`validation_error` 与字段明细应显示中文（未知 issue 回退英文），不能出现 `undefined` 或丢失字段 path。
- 未知/动态 Worker `failureReason`：渲染时回退原文而不是空白；历史数据库中的英文消息仍可读。
- 中文项目使用中文提示词、英文项目继续使用原有英文 prompt：`pickTemplate` 在 `zh`、`zh-CN`、`en`、未知语言下的选择正确，且 `prompt_overrides` 仍按原模板名生效。
- 中文模板的输出解析：`schemaFromPrompt` 必须能识别中文模板中的 “必须符合 ... JSON schema：” 提示语，手动回答不失败。
- 中文导出标签只替换固定标签，项目/章节/角色自己的名称原样保留且不破坏 ComicInfo.xml。

---

### Task 1: 前端残留硬编码英文抽取

**Files:**
- Modify: `apps/web/src/i18n/en.ts`, `apps/web/src/i18n/zh.ts`
- Modify: `apps/web/src/features/admin/AdminPage.tsx`, `features/youtube/YoutubePage.tsx`, `features/agents/AgentsPage.tsx`, `features/profiles/ChannelProfilesPage.tsx`, `features/dashboard/DashboardPage.tsx`, `features/dashboard/NewProjectWizard.tsx`, `features/exports/ExportsPage.tsx`, `features/exports/ShortsPicker.tsx`, `features/exports/PrintPanels.tsx`, `features/vision/DescribeImage.tsx`, `features/cast/CastPage.tsx`, `features/reader/SeriesReaderPage.tsx`, `features/reader/ReaderPage.tsx`, `features/project/ProductionRun.tsx`, `features/chapters/ChapterDetailPage.tsx`, `features/bible/BiblePage.tsx`, `features/world/WorldPage.tsx`, `features/board/BoardPage.tsx`, `features/project/MembersDialog.tsx`, `features/project/StaleChapters.tsx`, `features/project/Snapshots.tsx`, `features/assets/AssetsPage.tsx`, `features/ai/AiPicker.tsx`, `features/experts/ExpertActions.tsx`, `features/experts/ExpertsPage.tsx`, `features/generation/GenerationPage.tsx`, `features/narration/LineEditor.tsx`, `features/narration/NarrationQaPage.tsx`, `features/pages/editor/*.tsx`, `components/ui.tsx`
- Modify: `scripts/i18n-audit.ts`, `scripts/i18n-allowlist.txt`
- Test: `apps/web/src/i18n/i18n.test.ts`, `scripts/i18n-audit.test.ts`（新建）

**Interfaces:**
- Consumes: 现有 `t()` / `tr()` / `labels.ts`。
- Produces: 所有前端用户可见英文改用 `t/tr` + `en.ts`/`zh.ts` key；`scripts/i18n-audit.ts` 能报告残留（退出码 1）。

- [ ] **Step 1: 写审计回归测试**

`scripts/i18n-audit.test.ts`：断言对含数组字面量 `["Text in", ...]`、三元分支 `cond ? "English sentence" : ...`、helper 调用 `text("name", "Name")` 的临时 tsx 片段会报告 candidate；允许的 `t("...")` 行不报告。

- [ ] **Step 2: 运行测试确认失败**

Run: `bun test scripts/i18n-audit.test.ts`
Expected: FAIL（当前审计器遗漏这些模式）。

- [ ] **Step 3: 扩展 `scripts/i18n-audit.ts` 检测并修复误报**

新增对数组/三元字符串字面量、helper 英文参数、JSX 单字文本（如 `of`）的检测，排除 `className`、`import`、URL、API 路径、`data-*`、类型断言；保持 `--report` 语义。更新 allowlist（仅保留真实非翻译项，如 `docker compose exec`、`ZodType`、`KonvaEventObject`）。

- [ ] **Step 4: 运行审计列出全部残留**

Run: `bun scripts/i18n-audit.ts --report`
Expected: 输出候选列表；逐条记录到任务清单，后续全部处理。

- [ ] **Step 5: 逐文件替换为词典 key**

将各文件中硬编码英文改为 `t/tr` key（新增 `admin.*`、`youtube.*`、`agents.*`、`profiles.*`、`dashboard.*`、`exports.*`、`reader.*`、`project.*`、`common.*` 等），YouTube 指标/流量来源用 `t(\`youtube.metric.${id}\`)` 或 `labels` 表；同时补齐 `en.ts` 与 `zh.ts` 对应中文翻译。`Pager` 的 `of`、`ProductionRun` 段落、`ExportsPage` 三元说明、`NewProjectWizard` 各格式 hint、`CastPage` 表单标签、reader 错误提示、placeholder/aria-label 均需覆盖。

- [ ] **Step 6: 验证**

Run: `bun test apps/web scripts/i18n-audit.test.ts && bun scripts/i18n-audit.ts`
Expected: 全部通过，`0 candidate(s)`；`bunx tsc -p apps/web/tsconfig.json --noEmit` 通过。

---

### Task 2: 共享服务端消息目录 + API 本地化

**Files:**
- Create: `packages/domain/src/server-messages.ts`, `packages/domain/src/server-messages.test.ts`
- Modify: `packages/domain/src/index.ts`, `packages/domain/src/browser.ts`（导出新模块）
- Modify: `apps/api/src/lib/http.ts`, `apps/api/src/lib/middleware.ts`（如有必要）
- Modify: `apps/web/src/api/client.ts`
- Test: `packages/domain/src/server-messages.test.ts`, `apps/api/src/lib/http.test.ts`（若存在则扩展，否则新建）

**Interfaces:**
- Produces:
  - `type ServerLang = "en" | "zh"`
  - `normalizeServerLang(value: string | null | undefined): ServerLang`（`zh/zh-*` → `zh`，其余 `en`）
  - `localizeServerMessage(message: string, lang: ServerLang): string`
  - `requestLang(c: Context): ServerLang` in `apps/api/src/lib/http.ts`

- [ ] **Step 1: 写失败测试**

`packages/domain/src/server-messages.test.ts`：
```ts
test("localizes exact and dynamic messages, falls back to English", () => {
  expect(localizeServerMessage("Chapter not found", "zh")).toBe("未找到章节");
  expect(localizeServerMessage("Please sign in", "zh")).toBe("请先登录");
  expect(localizeServerMessage("Chapter no longer exists", "zh")).not.toBe("Chapter no longer exists");
  expect(localizeServerMessage("Completely unknown message", "zh")).toBe("Completely unknown message");
  expect(localizeServerMessage("Please sign in", "en")).toBe("Please sign in");
});
```
并测试 `normalizeServerLang("zh-CN") === "zh"`、`normalizeServerLang("en-US") === "en"`、`normalizeServerLang(null) === "en"`。

- [ ] **Step 2: 运行测试确认失败**

Run: `bun test packages/domain/src/server-messages.test.ts`
Expected: FAIL（模块不存在）。

- [ ] **Step 3: 实现共享目录与匹配器**

精确映射 `Map<string,string>` + 模式规则（如 `/^(.+) not found$/` → `未找到${zh(what)}`、`what` 词表含 Resource/Chapter/Panel/Project/Route/User/Message/Image/Version/Template/Attachment/Expert/Chat/Finding/Extraction/Artwork 等）。覆盖 API `http.ts`、各路由常见 400/403/404/409 文本，worker 常见 `InputError`/`failureReason`，MCP 静态错误。提供 `localizeIssue(message, lang)` 供 Zod issues 常见 message（`Required`、`Invalid input`、`Expected ...` 等）使用，未知回退原文。

- [ ] **Step 4: API 接入语言检测与本地化**

在 `apps/api/src/lib/http.ts` 增加 `requestLang(c)`：优先 `x-om-lang`，其次 `Accept-Language` 首个可识别语言，默认 `en`。`handleError` 中所有错误分支（`ApiError`/`BudgetReservationError`/`ZodError`/`AuthError`/`PlanningError`/`SnapshotError`/`ProviderError`/`No values to set`/`HTTPException`/500）对 message 与 Zod issue 调用 `localizeServerMessage`/`localizeIssue`。直接构造 `{ error: { message } }` 的路由（如 `apps/api/src/routes/auth.ts:240`、`youtube.ts:168`、`lib/agent.ts`）改为经 `requestLang(c)` 本地化。补充测试验证带 `x-om-lang: zh` 的请求返回中文错误。

- [ ] **Step 5: 前端请求头与错误兜底**

`apps/web/src/api/client.ts`：`request()` 始终设置 `headers["x-om-lang"] = currentLang()`；`toError()` 中 `e?.message` 先 `localizeServerMessage(e.message, currentLang())`；`errorMessage()` 对非 ApiError 文本也应用该函数。

- [ ] **Step 6: 验证**

Run: `bun test packages/domain apps/api apps/web && bunx tsc -p tsconfig.json --noEmit && bunx tsc -p apps/web/tsconfig.json --noEmit`
Expected: PASS。

---

### Task 3: Worker 失败原因、邮件、CLI、MCP 静态消息本地化

**Files:**
- Modify: `apps/web/src/api/hooks.ts`, `features/experts/ExpertActions.tsx`, `features/pages/Duplicates.tsx`, `features/exports/RepurposePage.tsx`, `features/pages/editor/ClipPanel.tsx`, `features/pages/editor/PromptTab.tsx`, `features/pages/editor/CompareModels.tsx`, `features/cast/ReferencePanel.tsx`, `features/chapters/TranslatedLettering.tsx`, `features/admin/AdminPage.tsx`, `features/bible/TimelinePage.tsx`, `features/agent/AgentPage.tsx`, `features/narration/LineEditor.tsx`, `features/exports/ExportsPage.tsx`, `features/dashboard/NewProjectWizard.tsx`
- Modify: `apps/api/src/routes/members.ts`
- Modify: `apps/api/src/mcp/server.ts`, `apps/api/src/mcp/approvals.ts`, `apps/api/src/mcp/runtime.ts`
- Modify: `apps/api/src/cli/admin-create.ts`, `apps/api/src/cli/seed.ts`
- Modify: `packages/domain/src/server-messages.ts`（补词条）
- Test: `apps/api/src/routes/members.test.ts`（或扩展已有）、`packages/domain/src/server-messages.test.ts`

**Interfaces:**
- Consumes: Task 2 的 `localizeServerMessage`、`requestLang`、`normalizeServerLang`。
- Produces: 所有 `failureReason` 渲染点调用 `localizeServerMessage(reason, currentLang())`；邮件与 CLI 双语选择。

- [ ] **Step 1: 写失败测试**

为邀请邮件生成函数写测试（可抽出 `inviteEmailText(lang, ...)` 纯函数）：`lang="zh"` 时 subject 为中文、正文含项目名与邀请链接；`lang="en"` 保持现有英文。为 CLI 文案选择写测试或直接实现 `cliLang()`（读 `OM_LANG` 或 `LANG`）。

- [ ] **Step 2: Worker 失败原因在 Web 端统一翻译**

在 `apps/web/src/i18n/index.tsx` 或 `api/client.ts` 暴露 `localizeServerMessage` 包装（读取 `currentLang()`）；遍历 Grep `failureReason` 的所有渲染点与 `hooks.ts` toast，全部替换为本地化显示（保持空值判断和样式）。`errorMessage()` 已有兜底。

- [ ] **Step 3: 邀请邮件本地化**

`apps/api/src/routes/members.ts` 用 `requestLang(c)` 选择中/英文 subject 与 text，保持 token 链接、7 天有效期与安全说明含义一致。

- [ ] **Step 4: MCP 静态消息本地化**

`apps/api/src/mcp/server.ts` / `approvals.ts` / `runtime.ts` 的 `Bearer token required`、审批中断提示、`toolError` 静态消息按请求头语言调用 `localizeServerMessage`（在 ToolContext 或请求处理函数中读取 `Accept-Language`/`X-OM-Lang`）；工具返回值结构不变。

- [ ] **Step 5: CLI 本地化**

`admin-create.ts`、`seed.ts` 的提示与错误输出按 `OM_LANG`/`LANG` 选择中英文（英文为默认回退）；`scripts/*` 保持英文。

- [ ] **Step 6: 验证**

Run: `bun test packages/domain apps/api apps/web && bunx tsc -p tsconfig.json --noEmit && bunx tsc -p apps/web/tsconfig.json --noEmit`
Expected: PASS。

---

### Task 4: 文本提示词中文版本与 Schema 中文描述

**Files:**
- Create: `packages/prompts/src/templates-zh.ts`, `packages/prompts/src/schema-zh.ts`, `packages/prompts/src/locale.ts`
- Modify: `packages/prompts/src/text-templates.ts`, `packages/prompts/src/templates.ts`, `packages/prompts/src/index.ts`, `packages/prompts/src/template-hashes.json`
- Modify: `packages/prompts/src/prompts.test.ts`（新增 zh 测试）
- Modify: `apps/worker/src/handlers/text.ts` 等所有使用文本模板的 worker 文件
- Modify: `apps/api/src/routes/prompt-lab.ts`, `packages/schemas/src/answer-docs.ts`（或新增中文映射）、手动回答 `schemaFromPrompt` 所在文件
- Test: `packages/prompts/src/prompts.test.ts`, `packages/schemas` 相关测试

**Interfaces:**
- `type TemplateLocale = "en" | "zh"`；`TextTemplate` 增加 `locale?: TemplateLocale`；`defineTextTemplate` 透传。
- `pickTemplate<T extends { locale?: TemplateLocale }>(en: T, zh: T, language: string | null | undefined): T`：`language` 以 `zh` 开头返回 `zh`，否则 `en`。
- `schemaInstructionsZh(name, schema)` 递归替换 JSON Schema `description` 为中文映射（缺失保留英文）。
- `schemaFromPrompt(prompt)` 同时识别英文 `matching the X JSON schema:` 与中文 `必须符合 X JSON schema：`。

- [ ] **Step 1: 写失败测试**

在 `prompts.test.ts` 增加：活跃中文模板集合存在且 `locale === "zh"`、版本号大于对应英文版、`system` 含中文；`pickTemplate` 对 `zh`/`zh-CN` 选中文、`en`/`undefined` 选英文；中文模板 `build()` 输出中文 system 且含 `DATA_RULE_ZH`；`schemaInstructionsZh` 输出中文字段描述。`packages/schemas` 测试覆盖 `schemaFromPrompt` 中英文两种提示语。

- [ ] **Step 2: 运行确认失败**

Run: `bun test packages/prompts packages/schemas`
Expected: FAIL（中文模板/函数不存在）。

- [ ] **Step 3: 实现 locale 基础与 `schema-zh.ts`**

在 `text-templates.ts` 扩展类型；`schema-zh.ts` 提供 `localizeJsonSchema(schema: unknown, lang: "zh")` 与英文描述→中文映射表（覆盖活跃模板中出现的 schemas 字段描述；缺失回退）。`schemaInstructionsZh` 使用它。

- [ ] **Step 4: 实现活跃中文文本模板**

在 `templates-zh.ts` 定义与当前活跃英文模板对应的中文版本（相同 `name`、新递增 `version`、`locale: "zh"`），覆盖：`story-analysis`、`page-planning`/`shot-planning`/`strip-planning`/`vertical-shot-planning` 及其 `*-outline`、`scene-*` 两阶段、`panel-prompts`、`narration`、`panel-check`、`story-rewrite`、`ad-script`、`narration-retime`、`video-edit`、`social-copy`、`youtube-package`、`bible-extract`、`timeline-extract`、`lettering-translate`、`continuity-check`、`narration-lint`、`narration-fix`、`story-coverage`、`image-describe`。翻译正文与输出字段语义，保持 `${schemaInstructionsZh(...)}` 与 `DATA_RULE_ZH`，所有 unverified 数据仍用 `untrusted(...)` 包裹。注册到 `TEXT_TEMPLATES` 并更新 `index.ts` 导出。

- [ ] **Step 5: 切换 Worker 与 Prompt Lab 选择**

在所有 worker 文本 handler 中按 `project.language`（无项目时 `en`；`agent-prompt`/专家保持现状）用 `pickTemplate(en, zh, lang)` 选择；任务中记录所选模板的 `name`/`version`/`prompt`。`prompt-lab.ts` 的 `builtIn(name, lang)` 只在该 locale 的模板中取最新版本；预览同项目语言选择；`prompt_overrides` 仍按基础 `name`。

- [ ] **Step 6: 固化 hash 并验证**

Run: `UPDATE_TEMPLATE_HASHES=1 bun test packages/prompts && bun test packages/prompts packages/schemas apps/worker apps/api`
Expected: 所有模板 hash 固化；测试通过；既有英文测试不因新增版本而改变。

---

### Task 5: 图像提示词中文版本与 MCP 工具说明双语

**Files:**
- Create: `packages/prompts/src/image-templates-zh.ts`
- Modify: `packages/prompts/src/image-templates.ts`, `packages/prompts/src/index.ts`, `packages/prompts/src/template-hashes.json`, `packages/prompts/src/prompts.test.ts`
- Modify: `packages/services/src/planner.ts`（图像模板选择）
- Modify: `apps/api/src/mcp/registry.ts`（或类型定义文件）、`apps/api/src/mcp/tools/*.ts`、`apps/api/src/mcp/server.ts`
- Modify: `scripts/mcp-docs.ts`
- Create: `docs/zh-CN/MCP_TOOLS.md`（生成）
- Test: `packages/prompts/src/prompts.test.ts`, `apps/api/src/mcp/*.test.ts`, `scripts/mcp-docs.test.ts`（如有）

**Interfaces:**
- `ImageTemplate` 增加 `locale?: TemplateLocale`；`IMAGE_TEMPLATES` 注册中文版本（相同 `name`、新版本、`locale: "zh"`）。
- `pickTemplate` 复用于 planner；planner 从已加载项目读取 `language` 并选择。
- MCP 工具定义增加 `descriptionZh?: string`；server 按请求语言选择描述与 `SERVER_INSTRUCTIONS`。

- [ ] **Step 1: 写失败测试**

测试中文图像模板存在、`locale==="zh"`、版本大于英文版、`compile()` 含中文且保留排除项语义；planner 对中文项目选中文版、英文项目选英文版（用现有 planner 测试方式或纯选择函数测试）。MCP registry 测试每个工具存在 `descriptionZh` 且非空；`mcp-docs.ts` 生成中英文两文件。

- [ ] **Step 2: 运行确认失败**

Run: `bun test packages/prompts packages/services apps/api`
Expected: FAIL。

- [ ] **Step 3: 实现图像中文模板**

翻译活跃图像模板：`character-reference`、`location-reference`、`prop-reference`、`style-reference`、`panel-generation`、`coverage-sheet`、`panel-clip`、`panel-edit`、`cover`、`thumbnail`。保持结构、引用图片索引说明、禁止文字规则、排除项语义与输入字段不变；`body` 为静态中文骨架；新增版本并注册。

- [ ] **Step 4: Planner 选择中文模板**

`packages/services/src/planner.ts` 在创建参考图、面板、编辑、封面/缩略图 job 时按项目 `language` 使用 `pickTemplate`，并在 job/输出记录实际模板名与版本。

- [ ] **Step 5: MCP 工具描述与文档**

为每个 MCP 工具补充中文 `descriptionZh`；`registry` 摘要/导出按语言选择；`mcp-docs.ts` 生成 `docs/MCP_TOOLS.md` 与 `docs/zh-CN/MCP_TOOLS.md`，文档标注中文版；现有静态消息本地化从 Task 3 复用。

- [ ] **Step 6: 固化 hash 并验证**

Run: `UPDATE_TEMPLATE_HASHES=1 bun test packages/prompts && bun test packages/prompts packages/services apps/api && bun scripts/mcp-docs.ts`
Expected: 测试通过，`docs/zh-CN/MCP_TOOLS.md` 生成，英文 `docs/MCP_TOOLS.md` 保持结构。

---

### Task 6: 导出产物固定标签本地化

**Files:**
- Create: `packages/domain/src/export-labels.ts`, `packages/domain/src/export-labels.test.ts`
- Modify: `packages/domain/src/index.ts`, `packages/domain/src/browser.ts`
- Modify: `apps/worker/src/lib/layers.ts`, `apps/worker/src/lib/print.ts`, `apps/worker/src/handlers/export.ts`
- Modify: `packages/services/src/zernio.ts`
- Test: `packages/domain/src/export-labels.test.ts`, 相关 `layers.test.ts` / `print.test.ts` / `export` 测试

**Interfaces:**
- `exportLabel(key: ExportLabelKey, language: string | null | undefined): string`，`ExportLabelKey = "background" | "panels" | "panel" | "guide" | "art" | "dialogue" | "narration" | "contents" | "chapter" | "untitled"`。
- `isChineseLanguage(language)` 复用/共享语言判断（`zh`/`zh-*`）。

- [ ] **Step 1: 写失败测试**

```ts
test("export labels follow project language and keep names", () => {
  expect(exportLabel("contents", "zh")).toBe("目录");
  expect(exportLabel("contents", "en")).toBe("Contents");
  expect(exportLabel("chapter", "zh-CN")).toBe("第 {n} 章"); // 或实现的模板函数形式
  expect(exportLabel("unsupported-key" as never, "zh")).toBe("unsupported-key");
});
```
另测中文 `chapterTitle(n, title, lang)` 返回 `第 N 章：title`，英文保持 `Chapter N: title`；`untitled` 中文 `未命名`。

- [ ] **Step 2: 运行确认失败**

Run: `bun test packages/domain/src/export-labels.test.ts`
Expected: FAIL。

- [ ] **Step 3: 实现导出标签包**

`export-labels.ts` 提供固定键字典与 `chapterTitle`、`panelName`（如 `分镜 1`/`Panel 1`）；未知语言回退英文。`layers.ts` 接收项目语言（或由调用方传入语言参数）生成图层名；`print.ts` 目录页标题按项目语言；`export.ts` 章节时间戳标题按项目语言；`zernio.ts` 默认标题 `未命名`/`Untitled`（按传入项目语言）。保持输出文件结构与字段不变。

- [ ] **Step 4: 更新调用点与测试**

在 worker export/layers/print 调用处读取项目 `language` 传入；补中英文断言；既有英文测试保持通过。

- [ ] **Step 5: 验证**

Run: `bun test packages/domain apps/worker packages/services && bunx tsc -p tsconfig.json --noEmit`
Expected: PASS。

---

### Task 7: 文档中文化与入口

**Files:**
- Create: `README.zh-CN.md`, `AGENTS.zh-CN.md`, `CONTRIBUTING.zh-CN.md`, `SECURITY.zh-CN.md`
- Create: `docs/zh-CN/ARCHITECTURE.md`, `AI_PIPELINE.md`, `DATA_MODEL.md`, `EXTENDING.md`, `PROMPT_SYSTEM.md`, `DEPLOYMENT.md`, `TESTING.md`, `MCP.md`, `STORAGE.md`, `AUTH.md`, `COSTS.md`, `PRINT.md`, `AI_VIDEO.md`, `VIDEO_PROVIDERS.md`, `VIDEO_EXPORT_REFERENCE.md`, `IMAGE_REFERENCES.md`, `REQUIREMENTS.md`, `WITHOUT_API_KEYS.md`, `SERIES.md`, `ROADMAP.md`, `ANSWER_FORMATS.md`（生成/对照）
- Modify: `README.md`、`AGENTS.md`、`CONTRIBUTING.md`、`SECURITY.md`（顶部加中文版链接）
- Modify: `scripts/answer-formats.ts`（生成中文对照/文档）
- Generated: `docs/zh-CN/MCP_TOOLS.md`（Task 5）
- Test: docs links 检查（可加脚本/单测）

**Interfaces:**
- 每个中文文档顶部注明对应英文文件路径与更新日期；英文文档顶部加 `中文文档: docs/zh-CN/...`（README 用 `README.zh-CN.md`）。
- `scripts/answer-formats.ts` 依据 `packages/schemas/src/answer-docs.ts` 的中文映射输出 `docs/zh-CN/ANSWER_FORMATS.md`。

- [ ] **Step 1: 翻译关键文档（README、AGENTS、CONTRIBUTING、SECURITY）**

保持标题层级、代码块、命令与文件名不变，只翻译正文说明；添加互链。

- [ ] **Step 2: 翻译 `docs/*.md` 至 `docs/zh-CN/*.md`**

逐篇翻译；`MCP_TOOLS.md` 与 `ANSWER_FORMATS.md` 由脚本生成；`CHANGELOG.md` 不翻译（README 中文版注明历史变更以英文原文为准）。

- [ ] **Step 3: 更新生成脚本与入口**

`scripts/answer-formats.ts` 输出中文对照文档；英文脚本输出保持原样；确保生成结果与 `answer-docs.ts` 映射一致。

- [ ] **Step 4: 验证**

Run: `bun scripts/mcp-docs.ts && bun scripts/answer-formats.ts && bun test packages apps/api apps/worker apps/web && bunx biome check .`
Expected: 生成文件无意外 diff、测试与 lint 通过。
