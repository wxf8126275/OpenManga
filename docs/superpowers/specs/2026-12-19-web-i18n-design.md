# Web 界面中英双语（i18n）设计

日期：2026-12-19 · 状态：待批准

## 目标

让 `apps/web` 的全部界面支持**简体中文 / English** 双语切换：

- 覆盖全部 30 个功能模块、公共组件、认证页、公共阅读页/连载页、管理后台、路由标题、弹窗、空状态、toast/确认提示、无障碍标签（`aria-label`/`title`/`placeholder`）。
- 默认跟随浏览器语言（`zh*` → 中文，其余 → 英文）；用户可在顶部栏/登录页/公共阅读页切换语言，选择持久化到 `localStorage`，并同步 `<html lang>` 与 `document.title`。
- 日期、时间、数字、列表统一按当前界面语言用 `Intl` 格式化。
- 英文保持默认语言与现有行为，已有 E2E 英文选择器不受影响。

## 非目标

- **服务端/领域生成的语言**：API 4xx/5xx 返回的 `error.message`、后台任务错误、旁白 QA/连续性检查等写入数据库的 `message`、导出目标检查的 `TargetIssue.message`（`checkExportTarget` 生成的英文句子，API 返回与任务结果均存英文）继续显示原文（需要独立的服务端 i18n）。前端自身的网络/兜底报错、确认弹窗文案会翻译，导出目标等**静态**标签/说明在 Web 侧按稳定 key/code 翻译。
- 用户/AI 生成的内容（故事、对白、旁白、评论、聊天、标题、Markdown）、导出文件内容、文件名、日志/JSON、命令/代码、模型名、Provider 名、字体名、品牌名不翻译。
- 共享包/API 提供的**静态**用户可见清单纳入 Web 字典（按稳定 key/code，缺失时回退原值）：`EXPORT_TARGETS` 的 label/notes、`RETENTION_LABELS`、`IMAGE_ASPECTS` 的 label/hint、`PRODUCTION_PRESETS` 内置名称/描述、内置风格预设 `BUILTIN_STYLE_PRESETS` 名称、`NARRATION_LANGUAGES` 名称。用户自建/自定义的名称（自定义模板、自定义风格、频道配置名称）保持原样。
- 语言名称按当前界面语言本地化（`Intl.DisplayNames([localeFor(lang)])`，如 zh 下“英语/中文（普通话）”）；语言切换控件本身固定显示 `中文` / `EN`。`SeriesReaderPage` 改用当前界面语言而非 `navigator.language`。
- UI 生成的**持久化默认值**（如新建快照未填名称时的 `"Saved production"`）在创建时使用当前界面语言写入（作为用户数据保存）；已存在的存储值不改写。
- 不做界面之外的区域设置切换（后端邮件、导出 PDF 等保持现状）。
- 不新增用户偏好数据库字段；语言选择只保存在浏览器 `localStorage`（键 `om-lang`），跨设备不同步。
- 不引入第三方 i18n 库。

## 现状

- `apps/web/src` 约 150 个 TS/TSX、4.3 万行；124 个 feature TSX + 5 个公共组件，粗估 2000+ 条用户可见英文文案。
- 无 i18n 框架/依赖；文案散落在 JSX 文本、属性、常量标签表、toast/确认框、`errorMessage()`、路由 `staticData.title`、`lib/title.ts` 的 `documentTitle()`、`components/ui.tsx` 的格式化函数（`fmt.date/timeAgo/num`）。
- `apps/web/src/styles/app.css` 已引入 `Noto Sans SC`，中文界面字形可用；`app.css` 字体栈含系统字体。
- E2E 用英文 role/text 选择器（如 `"Plan 12"`、`"Production run"`），Playwright 默认 `en-US`。

## 方案

- **A（弃）**：英文原文作 key 的轻量词典。改造快但类型安全弱、易留未翻译文案。
- **B（已选）**：轻量自研 + 命名空间 key 的**类型化双语词典**。`en.ts` / `zh.ts` 为唯一文案来源，`t(key)` 的 key 是 TS 联合类型；中英文 key 缺失、占位符不一致会在编译或测试期暴露。
- **C（弃）**：`i18next` + `react-i18next`。成熟但要加依赖和配置，仍需逐条改调用点。

## 设计

### 1. i18n 模块（`apps/web/src/i18n/`）

- `en.ts`：
  ```ts
  export type Message = string | { one: string; other: string };
  export const en = {
    "common.save": "Save",
    "common.itemsCount": { one: "{count} item", other: "{count} items" },
    // ...
  } as const;
  export type MessageKey = keyof typeof en;
  ```
- `zh.ts`：`export const zh: Record<MessageKey, Message> = { ... }`，键集合必须与 `en` 完全一致；占位符与单复数结构由单测校验。
- `index.tsx`：
  - `export type Lang = "en" | "zh"`
  - `detectLang(langs: readonly string[]): Lang`：首个 `zh` 前缀语言 → `"zh"`，否则 `"en"`
  - `normalizeLang(v: unknown): Lang | null`
  - `translate(lang: Lang, key: MessageKey, vars?: Record<string, string | number>): string`
    - 复数：消息为 `{ one, other }` 时按 `vars.count === 1` 选分支（中文同样走该结构，两类语言结构一致）；
    - 插值：`{name}` 用 `vars` 替换；缺失变量保留原占位符，便于测试/发现遗漏；
  - `I18nProvider`：`lang` 状态初始化顺序 `localStorage("om-lang")` → `detectLang(navigator.languages)` → `"en"`；`setLang` 写入 `localStorage`、更新 `<html lang>`（`zh-CN` / `en`）与模块级当前语言；`useT()` 返回绑定当前语言的 `t(key, vars?)`；`useLang()` 返回 `{ lang, setLang }`。
  - 非 React 代码（`api/client.ts` 等）使用 `currentLang()` / `tGlobal(key, vars?)`。
  - `main.tsx` 在首次渲染前初始化语言并设置 `<html lang>`，避免中文用户首屏 `lang` 闪烁。
- `format.ts`：
  - `localeFor(lang)`：`zh-CN` / `en-US`；`useFormat()` 返回 `date`、`dateTime`、`time`、`number`、`list`、`relative` 等格式化函数；`fmt`（`components/ui.tsx`）改为复用这些函数并跟随当前语言。
  - 所有直接 `toLocaleString()` / `toLocaleDateString()` / `toLocaleTimeString()` 调用改为显式传入 `localeFor(lang)`；保留原有 `UTC`/时区语义。
- `components/LanguageSwitch.tsx`：可复用的中英切换控件（显示 `中文` / `EN`，带本地化 `aria-label`），放在：
  - `AppShell` 桌面顶部栏与手机菜单；
  - 认证页 `AuthCard` 顶部；
  - 公共阅读页 `ReaderPage` 与连载阅读页 `SeriesReaderPage` 顶部。
- 路由标题：`router.tsx` 的 `staticData.title` 改为 `staticData.titleKey: MessageKey`；`DocumentTitle` 用 `useT()` 翻译；film 项目的 `Pages → Shots`、`Page editor → Shot editor` 替换也通过 `t()` 完成；`lib/title.ts` 保持纯拼接函数并更新单测。

### 2. 文案改造规则

- 所有用户可见文案必须替换为 `t(key, vars)`：JSX 文本、按钮/标题/标签、`placeholder`/`title`/`aria-label`、确认框、toast、空状态、提示、选项、状态/类型/格式等标签映射、客户端校验/兜底错误。
- **不拼接句子片段**：整句做一个 key，用 `{name}` 等占位符（中文语序不同）；数字单位/复数用 `{ one, other }`。
- 含内联标签/加粗的文案拆成多段 key 或 JSX 片段，词典内不放 HTML。
- key 命名：扁平、点分、`<namespace>.<camelCaseDescription>`，命名空间：`common`、`nav`、`route`、`errors`、`auth`、`dashboard`、`project`、`story`、`cast`、`world`、`bible`、`chapters`、`pages`、`editor`、`narration`、`generation`、`exports`、`experts`、`agents`、`admin`、`assets`、`profiles`、`series`、`reader`、`comments`、`usage`、`youtube`、`video`、`vision`、`board`、`account`、`ai`、`agents`。
- 同英文在不同语境含义不同时用不同 key（如 `common.open` 与 `editor.openSelected`），不靠上下文参数。
- 不翻译：用户/AI 内容、技术标识（UUID、URL、模型名、Provider 名、命令、代码、日志、JSON）、字体名、品牌名（OpenManga、YouTube、OpenAI、Claude、Gemini、Kokoro、ElevenLabs 等）。保留 `OpenManga` 等品牌原样；语言名称随当前界面语言本地化，语言切换控件本身固定 `中文` / `EN`。
- 服务端/领域生成的 `ApiError.message`、任务错误、QA finding message、`TargetIssue.message` 原样显示；前端 `toError` 的 `network` / `413` / `5xx` / `请求失败`、`errorMessage()` 的 `input` 标签、预算超限确认提示用 `t()`。
- 共享包静态标签在 Web 字典中按 key/code 映射（见非目标），并用单测确认内置清单每个 key 都有词条；`describeShotRun` 等可由结构化字段在 Web 侧重新拼出的文案，改为按当前语言格式化，不直接显示领域函数返回的英文句子。
- 中文文案风格：简体、简洁、面向创作者；统一用「你」；术语按下方词汇表。

### 3. 术语表（节选，实现时统一）

| English | 中文 |
|---|---|
| Story | 故事 |
| Chapter / Scene / Page / Panel / Shot | 章节 / 场景 / 页面 / 画格 / 镜头 |
| Cast / Character | 角色 / 角色 |
| World / Location / Prop / Style | 世界观 / 地点 / 道具 / 风格 |
| Story bible / Character bible | 故事设定集 / 角色设定集 |
| Reference / Version | 参考图 / 版本 |
| Generation / Planning | 生成 / 规划 |
| Lettering / Bubble / SFX | 文字排版 / 气泡 / 拟声词 |
| Narration / Voice / Timing | 旁白 / 音色 / 时长调整 |
| Export / Production run / Snapshot | 导出 / 一键生产 / 快照 |
| Preset / Profile / Series | 预设 / 频道配置 / 连载 |
| Expert / Agent / Usage / Admin | 专家 / 代理 / 用量 / 管理后台 |
| Asset / Storage / Comment | 素材 / 存储 / 评论 |
| Provider / Credential / Batch / Job / Queue | 服务商 / 凭证 / 批处理 / 任务 / 队列 |
| Draft / Approved / Locked / Superseded | 草稿 / 已批准 / 已锁定 / 已替换 |
| Archive / Trash / Shorts / Film / Webtoon / Comic | 归档 / 回收站 / 短视频 / 影片 / 条漫 / 漫画 |
| Consistency / Continuity / Repurpose / Thumbnail / Cover | 一致性 / 连续性 / 二次利用 / 缩略图 / 封面 |
| Caption / Subtitle (video) | 说明文字 / 字幕 |

### 4. 测试与校验

- `apps/web/src/i18n/i18n.test.ts`：
  - `en` 与 `zh` key 集合完全相等；每条消息占位符集合一致；单复数结构一致（`string` / `{one, other}` 同形）；
  - `translate` 插值、复数（中英文）、缺失变量保留占位符；
  - `detectLang` / `normalizeLang`（`zh`、`zh-CN`、`zh-Hans`、`en`、`ja`、空值、大小写）；
- `apps/web/src/i18n/format.test.ts`：中英文日期/数字/相对时间格式化。
- 更新 `lib/title.test.ts` 与相关既有测试；`apps/web/src/lib/*.test.ts` 保持通过。
- 共享静态标签覆盖测试：`EXPORT_TARGETS`、`RETENTION_LABELS`、`IMAGE_ASPECTS`、`PRODUCTION_PRESETS`、`BUILTIN_STYLE_PRESETS`、`NARRATION_LANGUAGES` 中的内置 key 均有 `zh` 词条（回退逻辑也有测试）。
- 覆盖度审计脚本：`scripts/i18n-audit.ts` 扫描 `apps/web/src/**/*.{ts,tsx}` 中未包在 `t()` 里的疑似英文 JSX 文本和 UI 属性，输出候选清单；实现末期逐项清零或加入书面 allowlist（技术字符串/品牌名/用户内容示例）。
- 全量校验：`bun test packages apps/api apps/worker apps/web`、`bunx tsc -p tsconfig.json --noEmit && bunx tsc -p apps/web/tsconfig.json --noEmit`、`bunx biome check .`、Web 构建 `bun run --filter @openmanga/web build`。
- E2E：确保 Playwright 使用英文 locale（默认 `en-US` 或显式固定），既有英文选择器继续通过；中文切换另做手工/冒烟验证。
- 实现分阶段按功能目录推进：i18n 基础与公共壳层 → 认证/仪表盘/项目/故事/角色/世界观/设定集 → 章节/编辑器/生成/旁白/导出 → 专家/代理/管理/素材/配置/连载/阅读器/评论/用量/YouTube/视频/视觉检查/画板/账户/AI → 审计收尾。

## Builder check 后的裁决（我的决定）

1. **共享包/API 静态文案**：纳入 Web 字典（按稳定 key/code 翻译，缺失回退原值），包括导出目标 label/notes、保留策略标签、图片比例 label/hint、内置生产预设与内置风格名称、旁白语言名称。动态生成的英文句子（`TargetIssue.message`、API/任务/QA 消息）仍按非目标保留英文；`describeShotRun` 由 Web 根据 `ShotRun` 字段本地化拼装。
2. **语言名称**：按当前界面语言用 `Intl.DisplayNames` 本地化；只有语言切换按钮固定显示 `中文` / `EN`。
3. **持久化的 UI 默认值**：如快照默认名称 `"Saved production"`，在创建时按当前界面语言写入；已有数据不改写。

## 留给实现者

- 各命名空间下具体 key 名与中文译法（遵循术语表与风格）。
- 复杂富文本（含内联链接/加粗）的具体拆分方式。
- 审计脚本的启发式与 allowlist 维护。
- Playwright 固定英文 locale 的配置位置（`tests/e2e/playwright.config.ts` 或每个项目配置）。
