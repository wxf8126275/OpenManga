> 中文译本，对应英文原文 [docs/ARCHITECTURE.md](../ARCHITECTURE.md)。翻译可能滞后于英文原文。

# 架构

## 运行时拓扑（一台 VPS，Docker Compose）

```mermaid
flowchart LR
  Browser -->|HTTPS| CF[Cloudflare tunnel<br/>profile: tunnel]
  CF --> Nginx
  Nginx -->|/app/*| SPA[(static SPA)]
  Nginx -->|/api/* , /cdn/* , /healthz , /mcp , /oauth/*| API
  Nginx -.->|X-Accel-Redirect /_protected_assets| Assets[(assets-data volume or S3 bucket)]
  API --> PG[(PostgreSQL)]
  API --> Redis[(Redis)]
  Worker --> PG
  Worker --> Redis
  Worker --> Assets
  API --> Assets
  Worker -->|HTTPS, with the run's own key| Providers[user's AI provider]
  API -.->|verify key / list models| Providers
  Worker -->|internal| Kokoro[Kokoro TTS]
  API -.->|health/preview| Kokoro
```

服务：`nginx`（对外入口、SPA、SSE 透传、资产服务）、`api`（Hono）、`worker`（BullMQ 处理器、
合成器、导出）、`migrate`（一次性迁移、参考数据、凭证重新加密）、`postgres`、`redis`、
`kokoro`（profile `tts`）、`mock-ai`（profile `mock`）、`cloudflared`（profile `tunnel`）。Postgres、Redis、Kokoro、
worker 和 mock-ai 从不发布到宿主机端口；只有 nginx 绑定一个，默认在回环地址上。

API 还为 AI 代理提供 MCP 端点（`/mcp`，其 OAuth 授权服务器位于 `/oauth/` 和
`/.well-known/oauth-*`），以及位于 `/api/public/shares/` 下的未认证读者链接；见 `docs/MCP.md` 和
`docs/SECURITY.md`。

**没有服务端级别的服务商密钥**：上面出站的 HTTPS 调用携带的是发起请求的用户添加的密钥，因此
API 和 worker 镜像不持有任何共享凭证。见 `docs/AI_PIPELINE.md`。

YouTube 数据是另一条出站路径：在配置了实例自己的 Google OAuth 客户端后，API 和
worker 每小时的 `youtube` 维护任务会用用户所连接频道的令牌调用 Google 的 Data、Analytics 和 Reporting API
（`packages/services/src/youtube.ts`，每次调用都在 `YouTubeClient` 接口之后，在
`AI_MOCK_MODE` 下被 fake）。见 `docs/DEPLOYMENT.md#youtube-stats`。

## 请求 → 任务 → 事件流

以 `POST /api/panels/:id/generate` 为例；每个排队的 AI 操作都遵循同样的步骤。专家聊天
也使用这些队列：`text-ai` 上的 `expert_reply` 写文本，然后 `image-generation` 上的 `expert_image` 绘制
一张可选图像。两者都在 worker 运行时通过 `GET /api/expert-chats/:id/stream` 流式发送更新。消息
保留其当前任务 id，因此重试不会被旧任务的迟到结果覆盖。

1. **API，同步地**（`apps/api/src/routes/*`）：用 Zod 校验请求体，运行权限门
   （`projectAccess`），检查服务器的每月上限和项目预算（`assertBudget`，402 `instance_budget_exceeded` /
   `budget_exceeded`），根据调用者自己的凭证校验该运行的
   服务商/模型选择（`apps/api/src/lib/ai.ts`，没有时 422 `credentials_required`），然后让 `GenerationPlanner`
   （`packages/services/src/planner.ts`）加载不可变版本、编译提示、选择参考图并创建其小型派生图。
2. **一个事务**：插入 `generation_jobs`、其 `generation_inputs` 行和一行 `outbox`
   （`addToOutbox`），然后返回 `202 { job }`。事务之外不入队任何东西，因此任务和它的
   发布意图要么都存在，要么都不存在。
3. **`OutboxDispatcher`**（`packages/queue/src/index.ts`）用
   `jobId = generation job id` 把待处理行发布到 BullMQ。它作为循环在 worker 中每秒运行，也会由 API 在提交后
   立即刷新（`jobs.kick()`），因此队列延迟不是一秒。查询是
   `... where status = 'pending' order by created_at limit 100 for update skip locked`，因此多个进程可以
   同时分发，而且因为 BullMQ 按 `jobId` 去重，在发布和标记之间崩溃只会重新发布
   同一个任务。
4. **Worker**（`apps/worker/src/main.ts`、`processors.ts`、`handlers/*`）：每个队列一个 BullMQ worker，各自有
   自己的并发。`runGenerationJob`（`apps/worker/src/lib/runner.ts`）是共享生命周期——幂等启动、
   尝试计数、服务商调用前后检查取消、重试分类（`ProviderError` 决定是否可重试；其他一切都变成 `UnrecoverableError`，让 BullMQ 停止）、
   安全失败消息和事件发射。
5. **结果**：新资产加上 `generation_outputs` 和 `ai_usage` 行，在重新检查
   取消的事务中激活——已取消的输出会被存储但绝不激活——然后在 Redis 发布/订阅
   （`EventBus`，每个项目一个频道）上发布。
6. **SPA**：API 通过 SSE 流式发送项目事件（`GET /api/projects/:id/events`，每个流一个专用 Redis 订阅者
   连接，约每 15 秒一次保活 ping，`x-accel-buffering: no`）；客户端使受影响的
   TanStack Query 键失效。

队列及其承载的工作：

| 队列 | 工作 | 并发环境变量 |
| --- | --- | --- |
| `text-ai` | 故事分析、改写、章节/镜头规划、页面提示、旁白文本、分镜检查、图像描述、YouTube 包文本、故事圣经提取、连续性检查 | `TEXT_WORKER_CONCURRENCY`（4） |
| `image-generation` | 参考图、分镜、封面、视频缩略图 | `IMAGE_WORKER_CONCURRENCY`（24） |
| `image-edit` | 蒙版编辑 | `IMAGE_EDIT_WORKER_CONCURRENCY`（6） |
| `tts` | 旁白合成 | `TTS_WORKER_CONCURRENCY`（4） |
| `export` | 除视频外的每种导出（页面、PDF、条漫、EPUB/CBZ、ZIP 包、音频、YouTube 包） | `EXPORT_WORKER_CONCURRENCY`（1） |
| `render` | 视频渲染（`video_pages`、`video_panels`、`video_shorts`）和项目导入，因此一小时的渲染绝不会拖延 PDF | `RENDER_WORKER_CONCURRENCY`（1） |
| `image-batch` | 把批量运行的图像或文本任务提交到服务商的批处理 API | 固定为 1 |
| `video-generation` | 某个镜头的视频片段：等待其服务商（或用 ffmpeg 编码免费静帧运动片段） | `VIDEO_WORKER_CONCURRENCY`（2） |
| `asset-processing` | 缩略图和提示参考图任务；目前没有东西入队它们（派生图是内联生成的） | 固定为 2 |
| `maintenance` | 每小时的清理周期，以及每 `BATCH_POLL_INTERVAL_SECONDS`（300）的服务商批处理轮询 | 固定为 1 |

worker 会消费每个队列，除非 `WORKER_QUEUES` 列出了某些（逗号分隔），这就是第二个 worker
容器只拿 `render` 的方式（见 `docs/DEPLOYMENT.md`）。它也只会拿它能服务的队列
（`QUEUE_NEEDS`，`packages/queue/src/workers.ts`）：`render` 需要 `ffmpeg`（路径上有 ffmpeg 和 ffprobe），`tts`
需要 `tts`（旁白合成开启）；`WORKER_CAPABILITIES` 会声明更多（`gpu`、`comfyui`）或去掉一个
（`-ffmpeg`）。它无法服务的队列会被留下，并在其日志中有警告，留给能服务的 worker。每 30 秒每个 worker
把它的条目——主机、队列、能力、它留下了什么及原因、版本——写入 Redis 的 `om:workers:` 下，90 秒过期，
Admin → Overview 列出活着的 worker，并在工作等待于无人接手的队列时警告。每个 worker 还运行 outbox 发布器和下面的
对账循环；两者都可以安全运行多次。

BullMQ 任务默认 3 次尝试，指数退避（5 秒，抖动 0.5），在 Redis 键前缀 `om` 下。worker
还会重新发布 Redis 条目已消失的 `queued` 任务，在启动后 15 秒以及每 5 分钟一次，因此
Redis 刷新或恢复绝不会搁置工作；并每 30 秒触碰 `/tmp/worker-heartbeat`（在其自己的容器内）以供健康检查。

容器的入口点是 `apps/worker/src/standby.ts`，而不是 `main.ts`。它是一个小进程（约 20 MB），
每 2 秒检查一次工作：worker 所接队列中等待、活动或到期的任务、待处理的 outbox 行、
未完成的任务行，或尚未摄取的服务商批处理。仅批处理轮询节拍不算。有
工作时，它把 `main.ts` 作为子进程运行，并在无工作 `WORKER_IDLE_STOP_SECONDS`（默认 300）后
停止该子进程（正常的 SIGTERM 关闭）。子进程停止期间，standby 写心跳，并在 Admin 中显示为 `<host>-standby`。
空闲一段时间后的第一个任务等待约 2 秒让 worker 启动。
`WORKER_IDLE_STOP_SECONDS=0` 会一直运行 `main.ts`。

## 预算预留

`JobService` 在写入生成或云端语音任务的任务与 outbox 时，预留其估算成本。一个
事务咨询锁在项目和 API 副本之间串行化预留。`projectBudget` 和
`instanceBudget` 包含未完成任务的剩余估算，在一条 SQL 语句中减去每个任务已记录的用量。最终、已取消和已暂停的任务释放其剩余额度；重试在调用服务商前预留一次新的
尝试。成本使用配置的费率快照和与生产规划器相同的估算，因此服务商的实际账单仍可能不同。没有配置费率的付费模型
无法在限额下运行。免费的本地、手动、mock 和订阅适配器不持有每次调用的额度。

浏览器显式的项目预算确认通过异步请求上下文传递，并在持久化前按任务所有者或管理员进行校验。服务器的每月上限始终会被检查。

## 生产快照

`packages/services/src/snapshots.ts` 把章节生产保存在 `chapter_snapshots` 中（迁移 `0055`）。一条 SQL
语句捕获场景、页面、分镜、规格、服装、嵌字、翻译嵌字、旁白、音频片段、
评论和通知。重新规划会在其应用事务中保存快照，然后替换页面；批量
分镜生成在把图像排队前，在批量任务组 id 下对每个受影响章节创建快照。

页面和项目概览暴露保存的操作。恢复一个组会在一个事务中恢复其所有章节，并先把当前生产保存为另一个组。活动的任务或运行，以及已批准或已锁定的内容会阻止恢复。项目行锁在恢复期间排除并发任务创建。恢复的页面
获得新的变更时间戳，以便下游视频被标记为过期。评论作者和代理/分享引用
按当前记录检查；恢复的通知尊重当前成员关系并保留其最新已读
状态。`snapshot_assets` 让保存的图像和音频在快照移除前不进入保留期和删除。
旁白清理会分离当前片段，并单独报告受快照保护的文件，而不是声称它们已被删除。

## 生产运行

一次生产运行（`production_runs`，`apps/api/src/lib/production.ts`）为项目驱动整条流水线——
分析、参考图、章节规划、提示、美术、旁白、音频、缩略图、YouTube 文本、渲染、YouTube 包
导出——一次一个步骤。它不添加新的任务机制：每个步骤都像人一样调用相同的路由，通过一个
**进程内 Hono 路由**，该路由挂载正常的 `/api` 路由（`mountApiRoutes`），并把运行的起始用户设置在
上下文上。那个路由不是 MCP 路由，也没有会话、CSRF 或速率限制中间件；每次调用仍然
经过 `projectAccess`、`assertBudget` 和凭证检查，因此步骤像上面那样通过
outbox 排队普通任务。

运行**在 API 进程内**推进：`POST /api/projects/:projectId/production-runs` 和
`POST /api/production-runs/:id/continue` 会立即推进它，且 `server.ts` 每 10 秒为
每个 `running` 中的运行调用 `tickProductionRuns`。每一轮完成其生成、音频或导出任务已完成的步骤，开始下一个，
并在审阅步骤（`waiting`）、仍在进行中的任务、失败（`failed`）或来自预算的 402
（`paused`，因此提高上限并继续会从同一步骤接着走）处停止。步骤只查看存在的内容
（`onlyMissing`、没有页面的章节等等），因此重启的 API 会从该行所在处恢复。一个运行上的并发
轮次由**行上的租约**防止：一轮原子地认领它
（`UPDATE … SET lease_owner = $me, lease_until = now() + 2 min WHERE status = 'running' AND (lease_until IS NULL OR
lease_until < now() OR lease_owner = $me)`），每 30 秒以及每次保存时延长，仅当它仍持有
租约且运行仍为 `running` 时写入（因此同时被停止的运行保持停止），并在返回时释放。`$me`
是进程 id 加每轮后缀，因此一个进程内的定时器节拍和 Continue 点击也互相排斥，
且 API 副本是安全的。每次变更都在通常的 `EventBus` 上发布一个
`production.updated` 项目事件（`{runId, status}`）。

**Update production。** `GET /api/projects/:projectId/staleness`（`packages/services` 中的 `pipelineStaleness`）按阶段报告
沿 故事 → 规划 → 提示 → 美术 → 旁白 → 音频 → 渲染 哪些内容已过期：在已应用分析之后修订的故事、没有规划或文本在规划后发生变化的章节、没有
准备提示的页面、没有图像或规格在其图像之后被编辑的分镜、没有旁白或分镜在旁白写成后发生变化的章节、没有当前音频的片段，以及比它所取材的任何东西都旧的整项目视频。“之后发生变化”是章节上的**源指纹**（`plan_fingerprint`、
`narration_fingerprint`，迁移 `0033`）：规划或旁白所取材内容的 md5（规划器读取的章节文本；
旁白提示读取的分镜、节拍和对白），由规划应用器和
旁白写入器记录并在 SQL 中比较（`planSourceFingerprint` / `narrationSourceFingerprint`）。用 `{ update: true }` 启动的运行是同一套机制少几个
步骤：从第一个过期阶段开始（每个阶段都由其之前的阶段制成），跳过缩略图和 YouTube
文本；其美术步骤也会重绘被编辑的分镜。然后渲染复用每个未变化的部分
（见 `docs/VIDEO_EXPORT_REFERENCE.md`）。

**修订的故事。** 当最新故事修订比已应用分析所读取的更新（`revisedStory`）时，
更新和普通运行都会重新分析它，然后分析审阅步骤**总是**等待，无论
审阅设置如何，因为重新分析可能会重构章节和角色。审阅显示
`GET /api/story-analyses/:id/diff`（`analysisDiff`）：保留的章节（及其源文本是否变化）、重命名、
新增和不再在故事中的章节，各自带有其页面和已绘制分镜，以及新增或不再提及的
角色、地点和道具。用户在 Story 页面应用它，勾选任何要移除的内容（删除随后会走
普通删除路由及其检查，在列出它们的确认之后），或直接继续运行，这会
应用它并保留一切。应用是增量的（`applyStoryAnalysis` 搭配 `mergeChapters`）：标题
相同的章节，否则位置相同但其标题已消失的分析生成章节，会被保留其页面并获得
新摘要、节拍和源文本；新章节插入其位置，故事丢弃的章节留在原处；
角色、地点和道具按 key 或名称匹配，绝不更改或移除。随后过期状态
让运行继续：规划步骤规划新章节，依此类推。文本变化的章节保留其页面，运行
绝不自行重新规划有页面的章节（那会替换页面和图像）：`review_plans` 步骤（在每个运行中位于
规划步骤之前）与规划过期的章节一起等待，由人保留每一个
（`POST /api/chapters/:id/keep { stage: "plan" }` 记录当前指纹）或重新规划它（普通的
`POST /api/chapters/:id/plan { replace: true }`；然后规划步骤等待那些规划）。旁白步骤之前的 `review_narration`，对旁白做同样的事（保留，或
`narration/generate { replace: true }`）。当没有内容过期时二者都会被跳过。

代理通过 MCP（`apps/api/src/mcp/tools/production.ts`）驱动同一套机制：`get_staleness`、
`start_production_run`、`update_production`、`get_production_run`、`continue_production_run`、
`cancel_production_run`、`keep_stale_chapter` 和 `keep_publishing_text` 在进程内调用这些路由。启动、更新和继续是 `spend` 操作，因此在
“Ask me first”连接上它们会等待用户批准；停止运行是普通的写入。

## 代码布局

`AGENTS.md` 拥有逐目录的列表。要记住的形态：

- API 是一组领域路由（`apps/api/src/routes/*`），负责校验、授权和入队。长工作绝不在
  请求内发生。
- API 和 worker 都需要的业务逻辑位于 `packages/services`——参考图选择和提示
  编译（`planner.ts`）、应用分析或规划（`apply.ts`）、资产、用量、预算、任务和 outbox、
  凭证、就绪状态、预检、合成。两侧都没有第二份实现。
- 纯函数位于 `packages/domain`（版式、气泡、文本折行、旁白分段、成本、重试
  策略、权限、视频时序），以 `@openmanga/domain/browser` 作为 Web 安全子集，使 Konva 编辑器和
  服务端合成器共享完全相同的几何。

## 关键设计决策

- **结构化状态是事实来源。**分镜是一个文档（画框、规格版本、角色版本、提示
  覆盖、图像变换）；图像是可替换的附件。这就是重新生成、迁移和
  确定性导出得以实现的原因。
- **在一切重要之处版本化：**故事修订、角色/地点/道具版本、项目样式版本、
  分镜规格版本、图像资产生系、提示模板版本。已批准和已锁定的版本不可变；
  改动会创建新版本。
- **确定性合成：**页面几何、气泡轮廓（`packages/domain/src/bubbles.ts`）和文本折行
  由编辑器和服务器 SVG 合成器共享，因此编辑器显示的就是导出渲染的。导出时
  不运行任何 AI。
- **窄的服务商边界：**`TextAIProvider`、`ImageAIProvider`、`TTSProvider`、批处理变体
  `TextBatchProvider` 和 `ImageBatchProvider`、`AssetStorage`、`MailProvider` 和 `JobQueue` 是仅有的
  接口；其他一切都是普通代码。运行哪个实现由运行指定的凭证按任务决定
  （`ProviderResolver`），而不是由服务器配置决定——没有要设置的服务商开关。
- **两级 mock：**进程内 fake（`AI_MOCK_MODE=true`，单元和集成测试）和 `apps/mock-ai`，一个
  使用 OpenAI 兼容 chat 和 images 线格式的 HTTP 服务，它执行真实服务商代码
  包括其重试和错误分类。`docs/TESTING.md` 有场景列表。
