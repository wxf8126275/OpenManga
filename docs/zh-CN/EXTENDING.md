> 中文译本，对应英文原文 [docs/EXTENDING.md](../EXTENDING.md)。翻译可能滞后于英文原文。

# 扩展 OpenManga

贡献者通常想添加的八件事的配方。每一份都追溯一个现有示例，因此你可以打开清单旁边的文件，照抄已经存在的形态。

请先阅读 [AGENTS.md](../AGENTS.md)——这些配方正是为保持其中列出的不变量而设计的。行号只是锚点，不是承诺；如果文件已经变动，请 grep 符号名称。

开始之前值得了解的两个约定：

- **Kind/name 联合类型是普通 TypeScript，而消费它们的大多数列表并不完整。** 没有 `default` 的 `switch` 会由编译器检查；带 `?? []` 的 `Record<string, …>` 查找则不会。每份配方都会说明哪些步骤编译器会替你发现，哪些只会在运行时静默失败。
- **`kind` 列是 `text`，不是 Postgres 枚举。** 添加新的生成类型或导出类型无需迁移。

---

## 1. 添加文本、图像或 TTS 服务商

不存在由服务器持有的服务商密钥。服务商只能通过用户保存的凭据访问，因此“添加服务商”意味着让目录了解它、编写协议适配器，并把凭据解析器接上以构建它。

| 关注点 | 所在位置 | 说明 |
| --- | --- | --- |
| 存在哪些服务商、它们的 base URL、建议模型、能力 | `packages/domain/src/providers.ts` | 浏览器安全；同时驱动 API 枚举*和* Web 选择器 |
| 文本协议格式 | `packages/ai-text` | `TextAIProvider` |
| 图像协议格式 | `packages/ai-image` | `ImageAIProvider` |
| 语音协议格式 | `packages/audio` | `TTSProvider` |
| 密钥校验与验证 | `packages/services/src/credentials.ts` | `CredentialService` |
| 为一次运行构建服务商 | `packages/services/src/providers.ts` | `ProviderResolver` |
| 定价 | `packages/domain/src/cost.ts` + `provider_rate_snapshots` | 先播种，之后可由管理员编辑 |

不变量 1 是硬线：**只有 `packages/ai-text`、`packages/ai-image` 和 `packages/audio` 可以包含请求或响应结构。** 如果 API、worker 或 Web 需要知道某个服务商的端点路径、头名称或 JSON 键，则适配器放错了位置。

### 清单

1. **`packages/domain/src/providers.ts` —— 添加 `ProviderKind` 和一条 `PROVIDER_CATALOG` 条目。**

   ```ts
   export type ProviderKind =
     | "deepseek"
     | "openai"
     …
     | "openai_compatible";
   ```

   条目带有 `label`、`baseUrl`（用户未提供时凭据继承的默认值）、`keyUrl`，以及三个建议模型列表。`providerSupports(kind, cap)` 根据*匹配的模型列表是否非空*推导能力——因此纯文本服务商必须让 `imageModels` 和 `ttsModels` 保持为 `[]`，而带有非空 `textModels` 列表的纯图像服务商会被提供用于文本运行，然后失败。`openai_compatible` 是唯一的例外：它声称具备每一种能力，因为调用本身是唯一能查明的方式。

   这一次编辑也是整个 API 和 Web 界面：
   - `apps/api/src/routes/ai.ts:13` 从目录构建其 Zod 枚举（`const KINDS = PROVIDER_CATALOG.map((p) => p.kind)`），因此 `POST /api/ai/credentials` 会立即接受新类型。
   - `apps/web/src/features/ai/AiPicker.tsx` 从 `PROVIDER_CATALOG` 渲染“添加密钥” `<select>`，并从 `providerCatalog(cred.kind)` 渲染模型 datalist。**Web 应用中无需添加任何东西。**

2. **在所属包中编写适配器。** 实现接口，别的一概不做：

   | 能力 | 接口 | 声明于 |
   | --- | --- | --- |
   | 文本 | `TextAIProvider` — `generateText`、`generateStructured` | `packages/ai-text/src/index.ts:54` |
   | 图像 | `ImageAIProvider` — `sizeFor`、`generate`、`edit` | `packages/ai-image/src/index.ts:68` |
   | 语音 | `TTSProvider` — `health`、`voices`、`synthesize` | `packages/audio/src/index.ts` |

   照着最近的现有形态做，而不是从零开始：
   - **OpenAI 兼容的 chat** —— 传入 kind 和 label 复用 `OpenAIChatTextProvider`（`packages/ai-text/src/meta.ts`）；无需新类。`google`、`openrouter`、`openai` 和 `openai_compatible` 都这样做。
   - **真正不同的文本协议** —— `AnthropicTextProvider`（`packages/ai-text/src/anthropic.ts`）是范本：它把 system 消息提升到顶层的 `system` 字段，并把流式增量组装进同一个 `TextResult`。
   - **OpenAI 形态的图像 API** —— 扩展 `packages/ai-image/src/compat.ts` 中的 `JsonImageProvider`，它已经提供了带重试、受并发限制的 POST。`MetaImageProvider` 和 `OpenRouterImageProvider` 就是这样做的。
   - **非 OpenAI 的图像 API** —— `GeminiImageProvider`（`packages/ai-image/src/gemini.ts`）是独立的。
   - **云语音** —— 扩展 `packages/audio/src/cloud.ts` 中的 `CloudTTS` 并实现 `request()`；返回原始 PCM，让 `pcmToWav` 包装它。每个语音服务商都必须交回 **24 kHz 单声道 WAV**，以便片段能与 Kokoro 输出拼接——这就是 `SynthesizeResult.wav` 的含义。

   每个适配器都必须正确处理的三件事：
   - **错误变为 `ProviderError`**（`packages/domain/src/provider.ts`），带有某个 `ProviderErrorCode` 值。代码决定队列是否重试：`RETRYABLE` 涵盖 `timeout`、`rate_limited`、`server_error`、`network`、`invalid_response`、`offline`、`model_loading`。使用 `classifyHttpStatus` 和 `classifyFetchError`，而不是自己发明映射，并把安全拒绝映射为 `content_policy`（在服务商层面不可重试；关于运行器随后如何处理它，见 §4）。
   - **如实报告用量。** `TextCallRecord` 和 `ImageUsage` 会提供给 `UsageService.record`。把缓存输入 token 从总数中拆分出来——`estimateCostUsd` 把 `cachedInputTokens` 视为 `textInputTokens` 的子集。
   - **用 `@openmanga/domain/browser` 中的 `ConcurrencyLimiter` 和 `withRetry` 包装调用**，如同每个现有适配器那样。限制器实例由解析器的缓存按 key+model 共享，这样一个用户的限流冷却会在其并发任务之间得到遵守。

3. **`packages/services/src/providers.ts` —— 给 `byokText`、`byokImage` 或 `byokTts` 添加一个 `case`。** 这些（以及下面的批量孪生函数）是唯一构建服务商的地方。base URL 的解析顺序是固定的：

   ```ts
   const base = cred.baseUrl ?? providerCatalog(kind)?.baseUrl ?? "";
   ```

   `default:` 分支已经会抛出不可重试的 `invalid_request`（“…… does not generate images”），因此你在这里忘记的类型会清楚地失败，而不是静默失败。

   **服务商批量 API（可选）。** 半价批量运行走同一文件中的 `byokTextBatch` / `byokImageBatch`，它们构建 `TextBatchProvider`（`packages/ai-text/src/batch.ts`）或 `ImageBatchProvider`（`packages/ai-image/src/batch.ts`）；目前只有 `openai` 和 `google` 有。它们的 `default:` 返回 `null`（“no batch API”）。API 允许哪些服务商走批量是 `packages/domain/src/cost.ts` 中的 `BATCH_CAPABLE_PROVIDERS`（对任何其他服务商的批量请求会以 400 拒绝）；请在那里也添加该类型。

4. **`packages/services/src/credentials.ts` —— 教会 `fetchModels` 如何列出模型。** `CredentialService.create` 在存储密钥*之前*通过列出模型来验证它，因此缺少列出分支的服务商会落入最后的 `else`（`GET {base}/models`，带 `authorization: Bearer …`），并以“model list failed”拒绝有效密钥。现有分支有 `elevenlabs`（`xi-api-key`）、`anthropic`（`?limit=1000` + `anthropic-version`）、`google`（`x-goog-api-key`，带 `supportedGenerationMethods` 的 `models` 数组），以及 OpenAI 形态的默认分支。然后 `listModels` 会把结果与目录的建议合并，并使用 `isImage`/`isTts` id 启发式按能力拆分——如果你的模型命名类似 `…-image-…` 却未出现在这些正则中，请添加进去。

   **如果你的服务商接受用户提供的 base URL**，它必须经过 `assertPublicHttpsUrl`。该辅助函数强制执行 HTTPS、不允许内嵌凭据，并解析主机以拒绝私有、回环、链路本地、CGNAT 和唯一本地地址。它之所以存在，是因为这些 URL 会从 compose 网络内部被请求；跳过它会把凭据表单变成针对 Postgres 和 Redis 的 SSRF 漏洞。目前只有 `openai_compatible` 接受 base URL（`create()` 对所有其他类型把 `baseUrl` 设为 `null`）。

5. **`packages/domain/src/cost.ts` —— 为你定价的每个模型添加一条 `DEFAULT_RATE_SNAPSHOTS` 条目。** token 费率是 **USD / 百万 token**；`imageUnitRate` 是 **USD / 张生成图片**。同一文件中的 `BATCH_RATE_SNAPSHOTS` 会从这些条目为 `BATCH_CAPABLE_PROVIDERS` 推导出半价批量费率；两者都会被播种。

   **没有费率快照会怎样：** 什么都不会坏，也不会收费。`UsageService.record` 调用 `rateFor(provider, model)`，`selectRate` 返回 `null`，`estimateCostUsd` 返回 `0`——`ai_usage` 行会以真实 token 计数、`rate_snapshot_id: null` 和 `estimated_cost_usd: 0.00000000` 写入。因此运行可用，仪表盘会少报，项目预算上限对该模型永远不会触发。因此播种费率关乎记账，而非功能。

   播种是单向的、按 (provider, model) 进行：`bootstrapReferenceData` 会**跳过**已存在的组合，因此在代码中编辑已播种的数字不会更新已部署的数据库。要修正价格，请添加一条带更晚 `effectiveFrom` 的*新*快照——通过 `POST /api/admin/rates`（`apps/api/src/routes/admin.ts`），或在全新安装时添加新的播种条目。`selectRate` 会选取在调用时间戳生效的最新快照，因此历史保持完整。

6. **按图片统一计费的服务商需要两处额外编辑。** 按 token 计费的图像服务商对输入像素计费；统一费率的服务商按图片收费，输入尺寸免费。差异体现在成本*和*我们发送的内容上：

   | | 按 token 计费（OpenAI、Gemini） | 按图片统一计费（Meta） |
   | --- | --- | --- |
   | 费率字段 | `imageInputRate` / `imageOutputRate` | `imageUnitRate`，token 费率 `0` |
   | 用量字段 | `imageInputTokens` / `imageOutputTokens` | `images` |
   | 参考图衍生尺寸 | `REFERENCE_MAX_WIDTH` × `REFERENCE_MAX_HEIGHT`（192×288） | `FLAT_RATE_REFERENCE_MAX_WIDTH` × `…HEIGHT`（768×1152） |

   把服务商字符串添加到 `packages/services/src/assets.ts:34` 中的 `FLAT_RATE_IMAGE_PROVIDERS`，`AssetService.referenceParams` 会查询它来选择尺寸。无论哪种方式，不变量 2 仍然成立：标准参考图绝不被修改，请求携带小型缓存衍生图，并且**编辑目标和蒙版始终以全分辨率发送**，无论服务商的计费模型如何。

7. **Mock。** 有两个层级，行为不同：
   - **进程内 fake**（`AI_MOCK_MODE=true`，以及每个单元/集成测试）：`FakeTextAIProvider`、`FakeImageAIProvider`、`FakeTTSProvider`。`ProviderResolver.resolve` 会在构建任何真实对象*之前*短路到这些，因此新服务商不需要 fake——mock 模式仍会存储未验证的密钥并运行 fake。
   - **`apps/mock-ai`**：一个说 OpenAI/DeepSeek 协议格式的 HTTP 服务，用于演练真实适配器代码。它提供 `/chat/completions`、`/v1/chat/completions`、`/v1/images/generations` 和 `/v1/images/edits`，外加 `/__mock/scenario` 和 `/__mock/reset`。只有当你的适配器形态差异足够大、值得通过 HTTP 测试时才扩展它。

   失败场景是共享的：把 `[[mock:429]]`（或 `500`、`timeout`、`auth`、`quota`、`policy`、`invalid-json`、`schema-invalid`、`repairable`、`bad-image`、`slow`、……）放进任何提示词或故事中。`packages/testing` 中的 `scenarioFromText` 会解析它；fake 和 `mock-ai` 都会遵守。参见 `docs/TESTING.md`。

8. **测试。** 适配器测试挂载一个 `fetch` 桩，断言请求体、用量映射和错误代码——`packages/ai-text/src/ai-text.test.ts`（DeepSeek、Meta、Anthropic）、`packages/ai-image/src/ai-image.test.ts`、`packages/audio/src/audio.test.ts`。至少覆盖：请求结构、一个可重试状态、一个不可重试状态，以及用量数字。

---

## 2. 添加或修改提示词

所有提示词文本都在 `packages/prompts` 中。其他任何地方都没有提示词字符串——`docs/PROMPT_SYSTEM.md` 描述了编译后的各段；本节只关于编辑注册表。

### 清单

1. **选择文件。** 文本模板：`packages/prompts/src/templates.ts`（辅助函数在 `text-templates.ts`；专家对话模板在 `experts.ts`）。图像模板：`packages/prompts/src/image-templates.ts`。

2. **定义模板。** 文本模板通过 `defineTextTemplate`，其系统消息必须以 `templateHeader(name, version)` 开头、以 `schemaInstructions(SchemaName, Schema)` 结尾、必须包含 `DATA_RULE`，并且必须把每一段用户内容包在 `untrusted(tag, content)` 中：

   ```ts
   export const storyAnalysisV2 = defineTextTemplate<Parameters<typeof storyAnalysisV1.build>[0]>({
     name: "story-analysis",
     version: 2,
     description: "…",
     system: [templateHeader("story-analysis", 2), …, DATA_RULE, schemaInstructions("StoryAnalysis", StoryAnalysis)]
       .join("\n\n"),
     build(i) { … },
   });
   ```

   不变量 9 由 `untrusted()` 强制实施，它会中和关闭分隔标签的尝试。把故事文本插值进系统消息会留下提示词注入漏洞，而 `DATA_RULE` 是唯一告诉模型哪些标签是数据的东西。

   图像模板是 `ImageTemplate<I>` 类型的普通对象，带 `compile(input): string`。

3. **提升版本——不要编辑已发布的正文。** 每个任务行都存储 `template_name`、`template_version` 和最终的 `compiled_prompt`，因此旧生成保持可追溯。`bootstrapReferenceData` 为每个 (template, version) 插入一行 `prompt_versions`，如果发现同一版本有不同 `sha256`，会**记录 `"prompt template body changed without a version bump"` 并覆盖已存储的正文**——而这正是版本要防止的可追溯性损失。

   两个模板族的提升方式不同，很容易搞错：

   | | 文本 | 图像 |
   | --- | --- | --- |
   | 如何提升 | 添加一个**新导出**（`chapterPlanningV7`）并追加到 `TEXT_TEMPLATES`，保留旧导出仍注册 | 在现有导出上**就地**递增 `version` 并编辑其正文 |
   | 代码中的旧版本 | 保留并仍注册（`narration` 的 v1–v6 仍在用） | 不保留——只存在当前正文 |

   因此 `characterReferenceV1` 处于 `version: 5`，`panelGenerationV1` 处于 `version: 8`：这些导出名中的 `V1` 是历史遗留，没有任何含义。旧的图像 `prompt_versions` 行在数据库中保留，但之前的正文无法从仓库恢复。

4. **让调用方指向新版本。** 注册表持有所有版本；*当前*版本取决于调用方导入哪一个。没有任何东西会自动选择它。两侧都要更新，否则任务会记录错误的模板：
   - `apps/worker/src/handlers/text.ts` 构建消息（`storyAnalysisV3.build(…)`、按格式选择的一次性规划 `shotPlanningV4` / `stripPlanningV3` / `chapterPlanningV7`、逐场景的遍次 `chapterOutlineV3` + `scenePagesV3` 及其 strip/shot 孪生、`panelPromptsV5`、`narrationV6`）。
   - *创建*任务的 API 路由会在行上打上 `templateName` / `templateVersion`——`apps/api/src/routes/stories.ts`、`chapters.ts`、`pages.ts`、`audio.ts`（旁白文本）、`vision.ts`、`generations.ts`（YouTube 包文案）。忘记这一点会让该行声称一个从未运行过的版本。

5. **版本提升不需要改动 mock 服务商。** `packages/testing/src/mock-text.ts` 中的 `mockTextCompletion` 从头部读取模板名，去掉 `-vN` 后缀，并按名称路由：

   ```ts
   // Route by template name so version bumps don't need mock changes (versions with a different contract below).
   const name = tpl.replace(/-v\d+$/, "");
   ```

   只有在引入新模板*名称*时才添加 `byName` 条目，只有新版本改变了输出契约时才添加专用 `case`（这就是 `narration-v1` 与 v2+ 分开路由的原因）。

6. **用 Zod 校验输出。** 契约属于 `packages/schemas`（`story.ts`、`planning.ts`、`editor.ts`、`interchange.ts`、`vision.ts`），同时导出为 schema 和推断类型：

   ```ts
   export const ChapterPlan = z.object({ … });
   export type ChapterPlan = z.infer<typeof ChapterPlan>;
   ```

   `schemaInstructions` 通过 `z.toJSONSchema` 把同一 schema 序列化进提示词，因此模型会被告知确切要校验什么。流水线是 `packages/ai-text/src/index.ts` 中的 `runStructured`：**提取 → 校验 → 一次修复 → 清楚地失败**。`extractJson` 容忍散文、代码围栏、尾随逗号和被截断的响应；校验失败恰好触发一次由 `jsonRepairV1` 构建的修复调用；第二次失败会抛出携带调用记录的 `StructuredOutputError`，因此 token 仍会被计费。不变量 6 意味着：不要添加第二次修复，也不要添加接受未校验输出的回退。处理程序通过调用 `apps/worker/src/handlers/text.ts` 中共享的 `structured()` 辅助函数获得这些，它还会把编译后的提示词存储到任务上。

   **如果答案可以手工粘贴（手动模式）**，请在 `ANSWER_SCHEMAS` 中注册该 schema，并为每个字段在 `ANSWER_FIELD_DOCS`（`packages/schemas/src/answer-docs.ts`）中写一行说明，另外在 `answer-reference.ts` 中添加 `ANSWER_ASKED_BY`。这正是停放任务的答案格式（在应用中以及 MCP `get_manual_prompt`）、MCP `get_answer_schema` 和 [ANSWER_FORMATS](ANSWER_FORMATS.md) 所显示的内容。用 `bun scripts/answer-formats.ts` 重新生成该文档；当某个字段未记录或已提交的文档过期时，`answer-docs.test.ts` 会失败。

7. **测试。** `packages/prompts/src/prompts.test.ts` 断言 `name@version` 组合在 `allTemplateRecords()` 中唯一、故事内容留在其分隔符内，且旧版本仍注册（`narration` v1–v6）。新的模板名称或版本应得到同样的处理。

---

## 3. 添加导出类型

导出是确定性合成——不涉及 AI（不变量 7）。有六个地方命名一种类型；编译器会检查其中两个。

### 清单

1. **`packages/db/src/schema/jobs.ts` —— 把值添加到 `ExportKind`。** 无需迁移：`export_jobs.kind` 和 `exports.kind` 是带 `.$type<ExportKind>()` 的 `text` 列。该类型从 `@openmanga/db/types` 为 Web 应用重新导出。

2. **`apps/worker/src/handlers/export.ts` —— 在 `buildExport` 内的 `switch (job.kind)` 中添加一个 `case`。** 这是编译器强制执行的步骤：`buildExport` 返回 `Promise<OutFile[]>`，而 switch **没有 `default:`**，因此没有 case 的新 `ExportKind` 会让函数末尾可达，`tsc --noEmit` 失败。这种配对是双向的，这就是步骤 1 和 2 不会脱节的原因。

   返回 `OutFile[]`：

   ```ts
   type OutFile = { name: string; mime: string; width?: number; height?: number; durationMs?: number } & (
     | { data: Uint8Array }
     | { path: string }
   );
   ```

   `{ data }` 是内存中的字节；`{ path }` 是磁盘上已有的文件。**大输出流式写入磁盘**——多文件导出通过 `ZipWriter` 构建（`apps/worker/src/lib/zip.ts`，不压缩存储，内存中只有当前条目）并返回 `{ path: await zip.close() }`；视频导出返回渲染文件的路径。内存装不下的条目通过 `deps.assets.storage.stream(key)` 以 `zip.addStream(name, stream, size)` 加入，`youtube_package` 对它所重新打包的视频就是这样做的；超过 4 GiB 时存档会自动切换到 ZIP64。PDF 用 `PdfWriter`（`apps/worker/src/lib/pdf.ts`）逐页写入，CBZ 或 EPUB 用 `writeBook`（`apps/worker/src/lib/ebook.ts`）从渲染页的异步生成器写入；两者都返回 `{ path }`。单个小输出（时间线 JSON、`.srt`）返回 `{ data }`。`AssetService.store` 接受同样的 `{ data } | { filePath }` 拆分，因此任何一种存储都不需要经过内存往返。

   一切都在 `withTempDir(deps.config.TEMP_ROOT, …)` 内运行并接收 `dir`。指向 `dir` 之外的 `{ path }`，或回调返回后才创建的文件，会产生指向已删除文件的资产行。

   进行过程中调用 `progress(p)`。该辅助函数不仅是进度条：它写入 `export_jobs.progress`、发布 `export.updated` 事件，并在行返回 `cancel_requested` 时抛出 `ExportCancelled`。**从不调用 `progress()` 的类型无法在运行中途被取消。**

3. **`packages/services/src/readiness.ts` —— 把类型添加到 `EXPORT_AREAS`。** “区域”是该类型所依赖的内容域；恰好有两个，`art` 和 `narration`，在 `ReadinessIssue.area` 上声明。

   ```ts
   export const EXPORT_AREAS: Record<Exclude<ExportKind, "project_import">, ("art" | "narration")[]> = {
     png_pages: ["art"],
     …
     video_panels: ["art", "narration"],
   };
   ```

   键类型是每个 `ExportKind`，因此编译器会要求该条目。请谨慎选择区域：它们决定哪些就绪问题会阻塞导出（`issuesForExport`），而赋予太少区域的类型会发出空白分镜或无声旁白，却报告成功。当某种类型确实不依赖任何东西时，特意使用 `[]`（如 `project_json` 所做）。

4. **`apps/api/src/routes/exports.ts` —— 把值添加到 `ExportOptions` 中的 `kind` 枚举。** 这个 Zod schema 既是运行时校验器也是 OpenAPI 请求体（`openApiSpec` 对它运行 `z.toJSONSchema`），因此无需单独修改文档。类型系统没有任何东西把 `z.enum([…])` 链接到 `ExportKind`；忘记它会让新类型的每个 POST 都被 400 拒绝。

   此文件中还有两件事：
   - 按类型的选项桶（`pdf`、`webtoon`、`audio`、`video`）位于同一 schema 上。worker 把它们重新声明为本地 `Opts` 类型，并把任务的 `options` 强制转换到它——该转换未经检查，因此添加到 Zod schema 但未添加到 `Opts` 的选项在 worker 中会静默为 `undefined`。
   - POST 处理程序中有一个**硬编码的章节必需列表**（`["narration_audio", "timeline"]`；每种基于页面的类型都可以覆盖整个项目，Web 应用的 `WHOLE_PROJECT` 集合提供了该选项）。缺少它的章节范围类型会被接受而无需 `chapterId`（或 `pageIds`），随后在 worker 中失败并抛出 `UnrecoverableError("No pages to export")`——即先 202 然后任务失败，而不是 400。
   - MCP 的 `create_export`（`apps/api/src/mcp/tools/exports.ts`）接受同一 schema，因此代理可以立即请求新类型；把它添加到其 `description` 列出的类型中，然后用 `bun scripts/mcp-docs.ts` 重新生成 [MCP_TOOLS](MCP_TOOLS.md)（当已提交的文件过期时 `catalogue.test.ts` 会失败）。

   路由返回 `202 { job }`，绝不是文件。下载走 CDN 资产路由（`apps/api/src/routes/assets.ts`，`cdnRoutes.get("/a/:id")`），它先授权，然后交给 nginx 处理 `X-Accel-Redirect`，或在 S3 存储时重定向到签名 URL（不变量 10）。那里无需添加任何东西。

5. **`apps/web/src/features/exports/ExportsPage.tsx` —— 给 `KINDS` 添加一个条目（第 23 行）。**

   ```ts
   const KINDS = [
     { value: "png_pages", label: "PNG page sequence", chapter: true },
     …
   ] as const;
   ```

   `chapter: true` 会显示章节选择器。`needsChapter` 执行 `KINDS.find(…)!.chapter`——一个非空断言，因此从别处到达此页面却没有 `KINDS` 条目的类型会导致运行时崩溃，并且任务列表会回退到原始的 snake_case 值。

   同一文件还保留 `AREAS`，即 `EXPORT_AREAS` 的**客户端副本**（它存在是因为 `packages/services` 仅限服务端），用于就绪预览，另有 `USES_LANGUAGE` 集合和 `isVideo()`。忘记 `AREAS` 会让侧边栏在 POST 返回 409 `export_not_ready` 之前立即承诺“没有缺失”。

   Web 类型无需更改：`apps/web/src/api/types.ts` 中的 `ExportListItem` 派生自数据库行类型。

6. **可选但推荐：** 把该类型添加到 `tests/integration/flow.test.ts` 的集成循环（它断言输出魔数字节）和 `scripts/smoke.ts`。跳过它们都不会失败，因此新类型在你做之前未被测试。

7. **仅对运行很多分钟的类型：** 把它添加到 `packages/services/src/jobs.ts` 中的 `RENDER_KINDS`，以便它使用 `render` 队列而不是 `export`，并且不会阻塞快速导出。

---

## 4. 添加排队任务类型

长时间的 AI 工作总是经过队列，并且任务行总是在同一事务中与其 outbox 行一起写入（不变量 8）。存在三个任务族：**生成任务**（`generation_jobs`，一个共享运行器）、**音频任务**（`audio_jobs`）和**导出任务**（`export_jobs`，§3）。

### outbox 规则

`JobService`（`packages/services/src/jobs.ts`）从不接触 Redis。它从调用方接收一个事务，并一起写入任务行、其输入和 outbox 行：

```ts
await addToOutbox(tx, {
  queue,
  jobName: j.kind,
  jobId: job!.id,
  payload: { jobId: job!.id, kind: j.kind },
  priority: j.priority,
});
```

`addToOutbox` 是对 `uniqueIndex("outbox_job_uq").on(queue, jobId)` 的 `onConflictDoNothing()`，这正是入队幂等的原因。`OutboxDispatcher`（worker 循环每秒一次，加上提交后由 API“踢”一次）用 `FOR UPDATE SKIP LOCKED` 和 `jobId = <job row id>` 发布待处理行，因此 BullMQ 也会去重。绝不要从路由调用 `queue.enqueue`：提交与入队之间的崩溃会使任务滞留，而另一方向的崩溃会运行一个行不存在的任务。

生产者侧总是同样的三行：

```ts
await deps.db.transaction(async (tx) => { …; await deps.jobs.createGenerationJob(tx, { … }); });
await deps.jobs.kick();
return c.json({ job }, 202);
```

### 清单——新的生成类型（常见情况）

1. **`packages/db/src/schema/jobs.ts` —— 把值添加到 `GenerationKind`。** 无需迁移（`kind` 是 `text`）。

2. **`packages/services/src/jobs.ts` —— 把类型添加到 `QUEUE_FOR_KIND`。** 它是 `Record<GenerationKind, QueueName>`，因此编译器会捕获缺失的条目。

   ```ts
   export const QUEUE_FOR_KIND: Record<GenerationKind, QueueName> = {
     story_analysis: "text-ai",
     …
     panel_edit: "image-edit",
     …
     image_batch_submit: "image-batch",
     text_batch_submit: "image-batch",
   };
   ```

   所选队列也会存储在行上（`generation_jobs.queue`）；取消、暂停和队列核对都从那里读取它。

3. **编写处理程序**，位于 `apps/worker/src/handlers/*.ts`，签名为 `(deps: WorkerDeps, job: GenerationJob) => Promise<Record<string, unknown>>`。返回的对象存储在 `generation_jobs.result` 中。在处理程序内：
   - 用 `deps.resolver.forJob("text" | "image", job)` 解析服务商——它读取运行存储的 `parameters.ai` 选择，因此重试使用相同的密钥和模型（不变量 1）。
   - 对于文本，调用 `handlers/text.ts` 中共享的 `structured()` 辅助函数，而不是直接调用服务商；它会记录用量、打上服务商请求 id 并存储编译后的提示词。
   - 在昂贵的步骤之间轮询 `isCancelRequested(deps, job.id)` 并 `throw new JobCancelledError()`。已取消的输出绝不会被激活（不变量 5）。
   - 对“此任务引用的东西已消失”抛出 `InputError`——它归类为 `invalid_input` 且不重试。
   - 对 SPA 显示的任何内容，用 `deps.events.publish(projectId, …)` 发布领域事件。

4. **`apps/worker/src/processors.ts` —— 在 `GENERATION_HANDLERS` 中注册处理程序。** 它也是 `Record<GenerationKind, …>`，因此这是编译器检查的。应能在服务商批量中运行的文本类型还需进入 `TEXT_HANDLERS`（`apps/worker/src/handlers/text-handlers.ts`）：批量提交器通过从该映射运行处理程序来收集每个任务的请求。

   ```ts
   export function generationProcessor(deps: WorkerDeps) {
     return (job: Job) =>
       runGenerationJob(deps, job, (g) => {
         const handler = GENERATION_HANDLERS[g.kind];
         if (!handler) throw new Error(`No handler for ${g.kind}`);
         return handler(deps, g);
       });
   }
   ```

5. **添加生产者** —— 一个在事务中创建任务并踢动调度器的路由，如上所述。从 `packages/domain/src/permissions.ts` 中的 `PRIORITY` 选择优先级（`interactive: 1, single: 2, page: 5, chapter: 8, maintenance: 10`）。

6. **其他什么都不用做。** `apps/worker/src/main.ts` 无需更改（四个生成队列——`text-ai`、`image-generation`、`image-edit`、`image-batch`——共享一个处理器），也不需要新的 SSE 事件类型——状态转换搭载现有 `job.updated` 事件，由运行器中的 `publishJob` 发布。

### 重试分类

`runGenerationJob`（`apps/worker/src/lib/runner.ts`）负责尝试次数、取消、失败消息和事件。`userFacingError` 把抛出的错误映射为 `(code, message)` 对：`ProviderError` 贡献自己的代码和 `userMessage`，`JobCancelledError` → `cancelled`，`InputError` → `invalid_input`，其他任何东西 → `internal` 并带通用消息（真实消息会记录并持久化到 `error_events`，绝不返回）。

然后：

```ts
const RETRY_ANYWAY: string[] = ["content_policy", "invalid_json", "invalid_response"];
const categories = code === "content_policy" ? policyCategories(…) : [];
const retryable =
  (e instanceof ProviderError && e.retryable) || (RETRY_ANYWAY.includes(code) && categories.length === 0);
const attemptsLeft = bullJob.attemptsMade + 1 < (bullJob.opts.attempts ?? 1);
```

因此服务商层面的 `retryable` 标志（来自 `packages/domain/src/provider.ts` 中的 `RETRYABLE`）在任务边界被放宽：内容策略拒绝和无法修复的 JSON 会得到它们的尝试预算，因为图像审核器是非确定性的，而修复路径通常只需要再采一次样本。例外是明确指出其安全类别的拒绝：该判定会在每次尝试中重复，因此会立即失败。重试会把行放回 `queued`，在 `failureReason` 中写入 `"… Retrying…"`，并重新抛出以便 BullMQ 以指数退避重新排队（3 次尝试，5 秒基数，±50% 抖动，在 `BullJobQueue.enqueue` 中设置）。耗尽或不可重试的失败会设置 `status: "failed"` 和 `failureCode`/`failureReason`，重置分镜，**在 `auth` 或 `quota` 时自动暂停批次其余部分**，并抛出 `UnrecoverableError` 使 BullMQ 停止。

如果你添加 `ProviderErrorCode`，请把其条目添加到 `packages/domain/src/provider.ts` 中的 `USER_MESSAGES`——它是 `Record<ProviderErrorCode, string>`，因此编译器会要求。

### 进度和 SSE 事件

生成处理程序不报告分数进度；运行器发布状态转换。导出任务是进度模型——`progress(p)` 写入列、发布带分数的 `export.updated`，并兼作取消检查点（§3）。

事件在 `packages/queue/src/index.ts` 中声明为 `AppEvent` 联合：`job.updated`、`panel.updated`、`reference.updated`、`analysis.updated`、`chapter.updated`、`audio.updated`、`export.updated`、`narration.updated`、`production.updated`。`EventBus.publish` 写入 Redis pub/sub 上的 `om:events:project:<id>`；API 在 `GET /api/projects/:projectId/events` 流式传输它（`apps/api/src/routes/system.ts`，带 `x-accel-buffering: no` 和约 14 秒的 ping）。**新事件类型需要在 `apps/web/src/api/hooks.ts` 的 `invalidateFor` 中有匹配的 `case`**，否则 SPA 会收到它却什么都不失效。

### 添加整个队列（较少见，工作量更大）

把名称添加到 `packages/queue/src/index.ts` 中的 `QUEUES`，在 `apps/worker/src/processors.ts` 中添加处理器，在 `apps/worker/src/main.ts` 的 `start` 映射中添加条目（由 `QueueName` 类型化，因此编译器会要求）并在 `packages/config` 中添加并发设置，把队列添加到测试 harness（`tests/integration/harness.ts`），添加一个调用 `addToOutbox` 的 `createExportJob` 风格创建器，并扩展 `JobService.reconcileQueue`——它只遍历三个已知的任务表，因此第四个在 Redis 清空后不会被恢复。

### 生产运行步骤

生产运行（`apps/api/src/lib/production.ts`）不是队列：API 进程每 10 秒推进每个运行中的运行（`tickProductionRuns`，在 `apps/api/src/server.ts` 中启动），并在每次开始或继续后推进。一个步骤通过调用与人相同的 REST 路由来完成工作，在进程内、以该运行的用户身份、通过由 `mountApiRoutes` 构建的私有路由器——因此访问检查、预检和预算上限都会生效，新步骤本身从不创建任务。（渲染步骤传递 `acknowledgeIssues: true`，因此就绪问题不会阻止它们。）

1. **把键添加到 `STEPS`**，按它应运行的顺序，并把标签添加到 `STEP_LABELS`（基于 `STEPS` 的 `Record`，因此编译器会要求）。如果某个选项开启或关闭它，在 `initialSteps` 中过滤它，并把该选项添加到 `RunOptions`、`apps/api/src/routes/production.ts` 中的 `StartRun`、`productionRuns`（`packages/db/src/schema/projects.ts`）上的 `options` 列类型，以及 `apps/web/src/features/project/ProductionRun.tsx` 中的复选框。
2. **把其启动器添加到 `START`。** 这是一个用 `!` 查找的 `Record<string, …>`，因此缺少条目不是编译错误：步骤会在运行时失败。启动器用 `x.call(method, path, body)` 调用路由——`text(x)` 携带该运行的文本 AI 选择和来自项目 `batchPolicy` 的批量标志；图像步骤传递 `image(x)` 加上 `batch: imageBatch(x.project)`——并返回 `{ status, jobIds | exportJobId, note }`：`running` 表示等待，`done` 或 `skipped` 表示继续。跳过已存在的内容——在已完成项目上的第二次运行绝不能再次花费（集成测试会断言这一点）。
3. **完成是通用的。** `check` 等待 `jobIds`（或 `exportJobId`）中的每个任务达到最终状态；排队其他工作的步骤（如 `audio` 那样）需要在那里有自己的分支。只有 `analyze` 会在部分失败时让运行失败；其他地方失败会变成备注，除非所有任务都失败。
4. **审核步骤**是以 `review_` 开头的键，返回 `{ status: "review", note }`；除非 `reviewGates` 开启，否则它会被丢弃，运行会在那里等到 `POST /api/production-runs/:id/continue`。

路由以 `budget_exceeded`（或 402）拒绝时，会暂停运行而不是使其失败。运行在进程内守卫下推进，该守卫假定只有一个 API 进程。

---

## 5. 添加布局模板、风格预设或生产预设

都是单文件添加。它们在一个重要方面不同：**布局模板和生产预设只存在于代码中**，而**风格预设会播种到数据库**并从那里读回。

### 布局模板

1. **`packages/domain/src/layout.ts` —— 追加到 `LAYOUT_TEMPLATES`**（目前 13 个）。框在单位正方形上是 0..1 归一化的，按 LTR 的阅读顺序；装订线和页边距稍后由 `applyGutters` 应用。

   ```ts
   {
     key: "four-grid",
     name: "4 grid",
     description: "Classic 2x2 grid",
     frames: [f(0, 0, 0.5, 0.5), f(0.5, 0, 0.5, 0.5), f(0, 0.5, 0.5, 0.5), f(0.5, 0.5, 0.5, 0.5)],
   },
   ```

   约束均在 `packages/domain/src/domain.test.ts` 中断言：至多 `MAX_PANELS_PER_PAGE`（5）个框、在边界内、应用装订线后不重叠。滚动长条（`webtoon-vertical`）请设置 `vertical: true`。

2. **其他什么都不需要，除非你想让它成为默认值。** `GET /api/meta` 直接从内存提供 `LAYOUT_TEMPLATES`，两个 Web 选择器遍历它并从 `t.frames` 渲染，规划提示词的候选列表在 `apps/worker/src/handlers/text.ts` 中推导。只在需要改变给定分镜数量默认获得的模板时编辑 `defaultTemplateForCount`。

3. **了解错误键的行为。** `packages/schemas/src/planning.ts` 中的 `PlannedPage.layoutTemplate` 是自由字符串，这是有意为之——模型可以返回任何东西。`applyChapterPlan`（`packages/services/src/apply.ts`）是宽容的：

   ```ts
   const tpl = layoutByKey(pg.layoutTemplate);
   const template = tpl && tpl.frames.length === n ? tpl : defaultTemplateForCount(n);
   ```

   严格检查在 API 侧（`apps/api/src/routes/pages.ts` 以 `badRequest` 拒绝未知键）和 `templateFrames`（会抛出）。因此命名不存在模板的规划会静默获得其分镜数量的默认值；而*用户*命名一个不存在的则得到 400。

### 风格预设

1. **`packages/domain/src/styles.ts` —— 追加到 `BUILTIN_STYLE_PRESETS`**（目前 11 个）。`definition` 是一个 `StyleDefinition`（`packages/schemas/src/editor.ts`）；除 `exclusions: string[]` 和可选的 `photoreal: boolean` 外，每个字段都是带默认值的字符串，文件顶部的共享 `common` 数组保存满足不变量 7 的标准文本/文字排版排除项。`photoreal: true`（`realistic` 所设置的）会在图像提示词中把漫画格式行换成实拍摄影，并把黑白项目的颜色指令变成黑白摄影。

   ```ts
   {
     key: "seinen",
     name: "Seinen Manga",
     definition: {
       summary: "Mature, grounded seinen manga illustration.",
       lineTreatment: "Fine detailed pen lines, realistic anatomy.",
       colorPolicy: "Black and white with grey tones.",
       …
       screenTones: "Gradient and texture tones.",
       lighting: "Naturalistic, low-key lighting.",
       exclusions: common,
     },
   }
   ```

   给 `StyleDefinition` 添加*字段*也意味着编辑 `styleSection` 以输出它。

2. **重新运行 bootstrap**（`bun packages/db/src/migrate.ts` 然后 bootstrap CLI，或直接重启 compose 的 `migrate` 服务）。预设按 `key` **upsert**：

   ```ts
   .insert(stylePresets)
   .values({ key: p.key, name: p.name, isBuiltin: true, definition: p.definition })
   .onConflictDoUpdate({ target: stylePresets.key, set: { name: p.name, definition: p.definition } });
   ```

   因此与费率快照不同，在代码中编辑预设*会*在下次启动时更新已部署的行。

3. **Web 应用无需更改。** 选择器读取 `GET /api/style-presets`，它从数据库返回内置项。只有当预设应成为按项目类型的*默认值*时，才在 `apps/api/src/routes/projects.ts` 中添加硬编码键。

### 色彩模式规则

预设带有自己的颜色措辞；项目带有 `colorMode`（`full_color | grayscale | bw_manga`，`projects` 上的 Postgres 枚举）。**项目的色彩模式优先。** `packages/prompts/src/image-templates.ts` 中的 `styleSection`：

```ts
const colorful = /full colou?r/i.test(s.colorDirective);
const colorPolicy = d && (colorful && MONOCHROME_WORDING.test(d.colorPolicy) ? "" : d.colorPolicy);
// Screentones are a monochrome technique whatever the preset calls them, so a colour project drops the line.
const screenTones = d && (colorful ? "" : d.screenTones);
```

`MONOCHROME_WORDING` 匹配“black and white”、“monochrome”、“grey/gray tones”、“screentone”、“halftone”、“no colour”。对于彩色项目，匹配的 `colorPolicy` 行会被丢弃，`screenTones` 会被无条件丢弃，因此一个提示词绝不会同时带有“Black and white with grey tones”和“Full color artwork”（相隔三行）。`colorDirective` 来自 `COLOR_MODE_DIRECTIVES[p.colorMode]`（`packages/domain/src/styles.ts`，在 `packages/services/src/planner.ts` 中设置），并在样式行之后追加，其后只有风格参考行。

**如果你的预设的单色措辞使用了正则不匹配的词汇，它会泄漏到彩色项目中。** 要么复用现有措辞，要么扩展 `MONOCHROME_WORDING`——并在 `packages/prompts/src/prompts.test.ts` 的色彩模式测试中添加一个用例。

---

### 生产预设

生产预设是项目创建时的一个选择，用于设置格式、风格、图像质量、目标时长、参考策略和批量策略。

1. **`packages/domain/src/presets.ts` —— 追加到 `PRODUCTION_PRESETS`**（类型为 `ProductionPreset`，目前五个）。`projectType`、`format`、`stylePresetKey`（一个 `BUILTIN_STYLE_PRESETS` 键）和 `colorMode` 填充新建项目向导自己的字段；API 只应用 `settings`。带 `preset: "<key>"` 的 `POST /api/projects` 会把 `settings` 合并到服务器默认值之上（格式的页面尺寸仍然优先），并用 `ProjectSettings` 校验结果；未知键是 400。类型尚未拥有的设置需要同时添加到 `ProductionPreset.settings` 和 `ProjectSettings`（`packages/schemas/src/editor.ts`）。
2. **其他什么都不需要。** 无需 bootstrap：`GET /api/production-presets` 直接从代码返回列表，连同调用方保存的项目模板（`preset: "template:<id>"`），向导读取它。该模块也从 `@openmanga/domain/browser` 导出。

## 6. 添加数据库迁移

1. **编辑 Drizzle schema**，位于 `packages/db/src/schema/`——`common.ts`（枚举和共享辅助函数）、`auth.ts`、`projects.ts`、`media.ts`、`jobs.ts`、`experts.ts`、`mcp.ts`，全部从 `index.ts` 重新导出。

2. **生成 SQL：**

   ```bash
   cd packages/db && bunx drizzle-kit generate --name <name>
   ```

   （或从根目录运行 `bun db:generate`，不带名称）。这会写入 `packages/db/drizzle/NNNN_<name>.sql` 以及一个快照和一个 `drizzle/meta/_journal.json` 条目。

3. **提交生成的 SQL、快照和 journal。** 迁移是提交的产物，不是部署时再现的东西。不要手工编辑生成的 SQL，并且**绝不要编辑已发布的迁移**——添加一个新的。如果你需要 drizzle-kit 无法表达的东西，在发布前把语句写入生成的文件，并检查快照仍然匹配。

4. **应用它。** 本地运行 `bun db:migrate`（即 `bun packages/db/src/migrate.ts`；它应用 SQL，不做其他事）。在 compose 中，`migrate` 服务运行 `bun apps/api/src/cli/bootstrap.ts`，它会重试数据库连接、应用迁移，然后调用 `bootstrapReferenceData`（提示词模板、风格预设、费率快照、可选的初始管理员）、轮换凭据加密并创建资产根目录。`api`、`worker` 和 `mock-ai` 都等待 `migrate: condition: service_completed_successfully`。

5. **检查浏览器安全的行类型。** `@openmanga/db/types`（`packages/db/src/types.ts`）是 Web 应用可以导入的唯一数据库入口——它仅含类型，把 `Date` 映射为 `string`，因为行以 JSON 到达：

   ```ts
   type Ser<T> = { [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K] };
   export type PageRow = Ser<typeof s.pages.$inferSelect>;
   ```

   SPA 渲染的新表需要在这里有一个 `…Row` 别名；现有表上的新列不需要任何东西（`$inferSelect` 会拾取它）。`apps/web/src/api/types.ts` 重新导出整个模块。从 Web 应用导入 `@openmanga/db` 本身会引入 Postgres 驱动并破坏构建。

6. **记住哪些*不*需要迁移。** `generation_jobs.kind` 和 `export_jobs.kind` 是仅在 TypeScript 中类型化的 `text` 列，因此新的任务和导出类型是纯代码更改。

7. **测试它。** `tests/integration/*` 创建并删除它们自己的临时数据库并在其上运行真实迁移，因此损坏的迁移会在那里失败。运行它们（见“在打开 PR 之前”）。

---

## 7. 添加 API 路由

### 清单

1. **在 `apps/api/src/routes/` 下选择一个或创建路由器模块**，每个域一个，每个都是 `new Hono<AppEnv>()` 并导出。`AppEnv`（`apps/api/src/context.ts`）携带请求的 `deps`、`requestId`、`log`、`user`、`sessionId` 和 `service`（代理行事时的 MCP 连接项目限制）。

2. **在 `mountApiRoutes`（`apps/api/src/app.ts`）中挂载它。** 五个路由器获得前缀（`/auth`、`/dev`、`/admin`、`/projects`、`/usage`）；其余挂在 `/` 并自己拥有若干顶层路径，因此 `chapterRoutes.get("/projects/:projectId/chapters", …)` 服务于 `/api/projects/:projectId/chapters`。`mountApiRoutes` 被使用三次：由公共 `/api` 子应用、由 MCP 工具调用的私有路由器（`apps/api/src/mcp/runtime.ts`）以及由生产运行运行器（`apps/api/src/lib/production.ts`），因此代理或运行执行的分毫不差就是浏览器的处理程序。代理绝不能到达的路由器挂在它之外，如 `/api/agents` 和 `/api/public` 那样。整个 `/api` 子应用已经具有 `loadSession`、`csrf`、限流，以及对除 `/auth/*`、`/meta`、`/docs*` 和 `/public/*` 之外所有内容的 `requireUser`。只有在 `/api` 之外挂载时才添加按路由的 `requireUser`（如 `/cdn` 所做）。

3. **把 Zod schema 声明为模块常量**，放在路由上方，并用 `doc()` 注册端点：

   ```ts
   const ChapterInput = z.object({
     title: z.string().trim().min(1).max(200),
     summary: z.string().max(10_000).default(""),
   });
   doc({ method: "POST", path: "/api/projects/:projectId/chapters", summary: "Create chapter manually",
     tag: "chapters", body: ChapterInput });
   chapterRoutes.post("/projects/:projectId/chapters", async (c) => {
   ```

   `doc()`（`apps/api/src/lib/openapi.ts`）是一个普通的模块级注册表，对路由或校验没有影响——忘记它只会让端点从 `/api/docs` 中缺失。传入与校验所用的*同一个* Zod schema；`openApiSpec` 对它运行 `z.toJSONSchema`，因此发布的契约不会偏离校验器。`path` 是包含 `/api` 的完整路径，使用 `:param` 语法。`auth: false` 标记真正公开的端点。

4. **处理程序主体的顺序：访问 → 解析 → 工作 → 响应。**

   ```ts
   const p = await projectAccess(c, uuidParam(c, "projectId"), "write");
   const input = await body(c, ChapterInput);
   const { db } = c.get("deps");
   …
   return c.json({ chapter: row }, 201);
   ```

   来自 `apps/api/src/lib/http.ts`：`body(c, schema)`（JSON 无法解析时 400 `bad_request`，然后 `schema.parse`）、`query(c, schema)` 和 `uuidParam(c, name)`——它对格式错误的 UUID 抛出 `notFound()` 而不是 400，因此扫描无法区分“坏 id”和“不是你的”。`ZodError` 统一渲染为 **422 `validation_error`** 并带 `details` 数组。Multipart 上传通过 `readImageUpload`（`apps/api/src/lib/uploads.ts`），它返回 413/415，而不是让大请求体通过。

   **大上传使用原始请求体，而不是 multipart。** `c.req.formData()` 会在任何东西能写入磁盘之前物化整个请求，因此 `POST /api/projects/import` 把 multipart 限制在 64 MB（`MAX_MULTIPART_BYTES`，在解析前对照 `content-length` 检查），否则将请求体视为文件本身：任何非 multipart 内容类型，文件名来自 `?name=` 或 `x-file-name`，对照 `IMPORT_MAX_UPLOAD_MB` 逐块写入磁盘。接受大内容的新端点应照抄这种形态，而不是求助于 multipart——并且 `Bun.serve` 的 `maxRequestBodySize`（`apps/api/src/server.ts`）必须覆盖你打算接受的最大请求体，否则连接会在上传中途关闭，调用方看到 502。

5. **用共享辅助函数授权，绝不临时授权。** `projectAccess(c, projectId, action)`（`apps/api/src/lib/access.ts`）返回项目行或抛出；`entityAccess(c, kind, id, action)` 先把任何子实体（章节、场景、页面、分镜、角色、版本、地点、道具……）解析到其项目。动作是 `read | write | generate | delete | manage`，由 `packages/domain/src/permissions.ts` 中的 `canPerform` 检查。

   需要保留的两个行为：**非成员得到 404，而不是 403**，这样项目存在性不会泄漏；软删除的项目是只读的。仅管理员的由器使用 `adminRoutes.use("*", requireAdmin)`。

   AI 路由还会调用 `assertBudget(c, projectId)`（402 `budget_exceeded`，可用 `x-allow-over-budget: 1` 绕过），并通过 `apps/api/src/lib/ai.ts` 解析该运行的服务商选择，当调用方未指定可用密钥时抛出 422 `credentials_required`。

6. **整个 `/api` 子应用的 CSRF 已经处理**，由 `apps/api/src/lib/middleware.ts` 中的 `csrf` 中间件完成：可读 `om_csrf` cookie 中的双重提交 token，在除 GET/HEAD/OPTIONS 外的每种方法上通过 `x-csrf-token` 头回传，以恒定时间比较。`/api` 内没有任何东西豁免——包括登录和注册。只有 `/api` 之外的路由跳过它：根健康端点、`/cdn/*`，以及 Bearer 认证的 `/mcp` 和 `/oauth/*`。如果你编写新的客户端，它必须读取 cookie 并发送头；`TestClient` 通过 `GET /api/auth/me` 播种它。

7. **抛出错误，不要格式化错误。** `ApiError(status, code, message, details?)`，配有简写 `notFound()`、`forbidden()`、`conflict()`、`badRequest()`。`handleError`（作为 `app.onError` 接入）把每种情况渲染为 `{ error: { code, message, details?, requestId } }`，把 `ZodError` 映射为 422，把 `AuthError`、`PlanningError` 和 `ProviderError` 映射为（→ `provider_<code>`，拒绝为 422，其他为 503），并把任何无法识别的东西变成记录并持久化的 500 `internal_error`，带通用消息。绝不要仅仅为了重塑错误而捕获它，也绝不要把服务商或堆栈细节放进响应。

8. **审计重要的变更：** `recordAudit(deps.db, { userId, projectId, action, targetType, targetId, requestId: c.get("requestId") })`。

9. **测试它。** 路由测试位于 `tests/integration/`（`apps/api` 只有少数单元测试，例如 `src/lib/uploads.test.ts`），并在进程内驱动真实应用。`startHarness()`（`tests/integration/harness.ts`）创建临时数据库、运行迁移、用 `AI_MOCK_MODE=true` 和 `TTS_PROVIDER=fake` 构建真实依赖、在 Redis DB 5 上启动真实 BullMQ worker，并调用 `createApp(deps)`——不绑定端口。`TestClient` 是一个 cookie-jar 客户端，其方法接收预期状态：

   ```ts
   await alice.post("/api/auth/register", { username: "alice", … }, 201);
   await alice.post("/api/auth/login", { identifier: "alice", password: "wrong password" }, 401);
   ```

   用 `waitFor(fn, { timeoutMs, label })` 等待排队的工作。

---

## 8. 添加 MCP 工具

MCP 工具是薄的：工具校验其参数、对调用分类，并在进程内调用现有 REST 路由，因此访问检查、预算、生命周期和审计都是路由自己的。先添加路由（§7），再添加工具。[MCP](MCP.md) 从代理侧描述了下面的行为。

### 清单

1. **用 `defineMcpTool` 在 `apps/api/src/mcp/tools/` 下的区域文件中定义它**（`projects.ts`、`panels.ts`、`generations.ts`、……），并把它添加到该文件导出的数组。`tools/index.ts` 中的 `MCP_TOOLS` 拼接这些数组；新的区域文件需要把其数组添加到那里。字段（`apps/api/src/mcp/registry.ts` 中的 `McpTool`）：
   - `name`（snake_case）、`title`，以及面向模型的 `description`：它做什么、副作用、是否花费、是否异步、接下来调用什么。
   - `input`（一个 Zod 对象；在合适处复用路由的 schema，如 `create_export` 所做）和 `output`。
   - 来自 `MCP_SCOPES`（`apps/api/src/mcp/scopes.ts`）的 `scopes`；当不同动作需要不同 scope 时用 `scopesFor`。
   - `sensitivity`：任何调用可能具有的最严重类别（`read`、`write`、`sensitive-write`、`spend`、`delete`）。
   - `idempotent`、`routes`（它包装的 REST 路由）和 `actionKeys`（审批记忆所用的稳定键）。

2. **对每个不是普通读取的调用进行分类。** 对于没有 `classify` 的非读取工具，`defineMcpTool` 会抛出。从 `tools/common.ts` 返回 `cls(sensitivity, actionKey, projectId, summary, { target })`：用 `projectOf` 从目标解析项目（绝不要信任调用方提供的项目），给调用自己的类别（`textSpend(ai, …)` 使手动模式文本成为写操作），并在 `target` 中放入目标的 `stamp(…)`，以便如果目标在用户决定前发生变化，审批应变为陈旧。

3. **用 `ctx.invoke(method, path, { body, query })` 编写处理程序。** 它以连接的用户身份调用路由，并把路由错误以路由自己的代码转换为工具错误。返回 `{ data, links? }`；只为图像块添加 `content`（见 `get_image`）。创建东西或启动任务的工具接收 `idempotencyKey: IdempotencyKey`。`/api/auth`、`/api/admin`、`/api/dev` 和 `/api/ai/credentials` 下的路径在私有路由器上无论工具请求什么都拒绝。

4. **重新生成目录：** `bun scripts/mcp-docs.ts` 重写 [MCP_TOOLS](MCP_TOOLS.md)。当已提交的文件过期时 `apps/api/src/mcp/catalogue.test.ts` 会失败，并且还会检查名称是唯一的 snake_case、花费工具的 description 说明它会花费，以及每个 scope 都被某个工具使用。新 scope 放在 `MCP_SCOPES` 中，并带上用户在同意页面上看到的描述。

5. **测试它**，在 `tests/integration/mcp.test.ts` 中，它用真实 token 驱动 `/mcp`，包括审批和幂等。

---

## 在打开 PR 之前

运行 CI 运行的相同检查。如果主机上没有 Bun，每一项都可以通过 `./scripts/bunx.sh <command>` 在容器内运行。

| 检查 | 命令 |
| --- | --- |
| Lint 和格式 | `bunx biome check .`（用 `bunx biome check --write .` 修复） |
| 类型检查 | `bunx tsc -p tsconfig.json --noEmit && bunx tsc -p apps/web/tsconfig.json --noEmit` |
| 单元测试 | `bun test packages apps/api apps/worker apps/web` |
| 集成测试 | `bun test tests/integration` |
| Web 构建 | `cd apps/web && bun run build` |

两个 tsconfig 都很重要——根目录的那个不覆盖 `apps/web`。

集成测试需要 compose 的 Postgres 和 Redis 运行。它们创建并删除自己的临时数据库并使用 Redis DB 5，因此你的开发数据是安全的：

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres redis
TEST_DATABASE_URL=postgres://<user>:<password>@postgres:5432/<db> \
TEST_REDIS_URL=redis://redis:6379/5 OM_NETWORK=openmanga_internal \
  ./scripts/bunx.sh bun test tests/integration
```

任何测试都不得花钱。单元和集成测试使用进程内 fake；端到端（`./scripts/e2e.sh <baseUrl>`）和冒烟测试（`bun scripts/smoke.ts <baseUrl>`）针对服务商被 mock 的技术栈运行。会调用真实服务商的测试不属于这些套件——见 `docs/TESTING.md`。

最后，**为每个提交签名**。OpenManga 使用 [Developer Certificate of Origin](https://developercertificate.org/)；没有 CLA。

```bash
git commit -s -m "Your message"
```

这会追加 `Signed-off-by: Your Name <your.email@example.com>`，它必须与你真实的 `git config user.name` 和 `user.email` 匹配。忘了？`git commit --amend -s` 修复最后一个提交，`git rebase --signoff HEAD~<n>` 修复最后 `<n>` 个——两者都重写历史，因此之后要强制推送。[CONTRIBUTING.md](../CONTRIBUTING.md) 有完整的细节。
