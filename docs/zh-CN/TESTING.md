> 中文译本，对应英文原文 [docs/TESTING.md](../TESTING.md)。翻译可能滞后于英文原文。

# 测试

任何测试都不花钱。单元和集成测试使用进程内 fake（`AI_MOCK_MODE=true`、`TTS_PROVIDER=fake`）；E2E
和部署冒烟测试要么在服务器处于 mock 模式下运行，要么让一个 BYOK 凭证指向使用真实服务商线格式的
`mock-ai` 服务。

| 层级 | 命令 | 需要 |
| --- | --- | --- |
| 单元 | `bun test packages apps/api apps/worker apps/web`（`bun run test`） | 无 |
| 集成 | `bun test tests/integration`（`bun run test:integration`） | Postgres + Redis；视频规格需要 ffmpeg |
| E2E | `./scripts/e2e.sh http://localhost:3480` | 运行中的技术栈 |
| 部署冒烟 | `bun scripts/smoke.ts http://nginx` | 运行中的技术栈 |

在容器中运行它们以保持宿主机干净：`./scripts/bunx.sh <cmd>` 把仓库挂载到
`oven/bun:1.4-debian`，并把安装缓存在 `openmanga-bun-cache` 卷中（`OM_ENV_FILE` 和 `OM_DOCKER_ARGS`
会被传递）。只有你在 `OM_NETWORK` 中指定网络时才加入 Docker 网络，例如
`OM_NETWORK=openmanga_internal` 以访问 compose 技术栈的 `postgres` 和 `redis`；绝不要让测试指向
生产技术栈的网络。

## 单元

在被覆盖代码旁一个 `*.test.ts`。各包断言的内容：

| 包 | 覆盖内容 |
| --- | --- |
| `packages/config` | 只有三个环境变量是必需的，无服务商密钥；生产可在零密钥下启动；mock 模式在生产中被拒绝；`PublicUrlService` 的同域和子域 URL |
| `packages/auth` | Argon2id 哈希/校验/拒绝、不透明令牌生成与哈希、注册输入规范化 |
| `packages/logger` | 按键和按值脱敏敏感信息 |
| `packages/storage` | put/read/exists/metadata/delete、`putFile` sha256、拒绝路径遍历、键不可见性、失败时清理临时文件；S3：SigV4 分段签名与 Bun 自己的预签名一致（带和不带会话令牌）、路径式与虚拟主机式寻址、公开端点和响应覆盖；设置 `TEST_S3_ENDPOINT`（例如带有 `openmanga-test` 桶的 MinIO）时进行一次真实往返和 70 MB 分段上传 |
| `packages/image-utils` | 派生图尺寸计算和宽高比保持、禁用放大、确定性缓存键和逐字节相同的输出、MIME 嗅探、元数据剥离、裁剪选择、编辑蒙版透明度、尺寸菜单选择 |
| `packages/schemas` | 故事/规划/分镜规格/编辑器校验、枚举优雅降级、旁白 v2 覆盖规则、部分补丁、每个粘贴模式答案 schema 都有有效示例记录，且 `docs/ANSWER_FORMATS.md` 保持最新 |
| `packages/domain` | 版式几何（≥10 个模板、无重叠、RTL 镜像、拆分/交换/阅读顺序）、气泡几何和尾巴、文本折行和避开面部的气泡放置、旁白分段和时间线、成本估算和按日期选择费率、权限和审批状态转换、重试分类和并发限流器、内容 lint 和 distress 语法、视频停留和 Ken Burns 方向、连续滚动取景（整页移动、按 `width` 确定尺寸）、YouTube 章节时间戳（首个为 `0:00`，仅在需要时用小时，单章不用）、每章目标时长预算和镜头范围内每个分镜的字数、条漫条接缝（对接、间隙、出血、溶解、淡出）、通过分镜裁剪映射的面部以及终止于面部的尾巴、构建标签；YouTube 链接解析（每种 URL 形式、忽略的参数、拒绝形似的宿主）、快照计划和 30 天保留规则、前 48 小时曲线（插值，绝不外推）和触达报告 CSV 归约 |
| `packages/prompts` | 编译后分镜提示的节顺序和确定性、分隔符隔离（故事无法关闭自己的标签）、唯一名称+版本注册表、按规划器版本的艺术指导绑定、色彩模式和格式指令、内置专家的提示 |
| `packages/ai-text` | 针对 fake HTTP 的 DeepSeek、Anthropic 和 Meta 服务商：请求形态、用量解析、429/5xx 重试、401 和策略不重试、超时、连接重置、流式增量组装；从散文/围栏/截断响应中提取 JSON 以及修复调用；批处理分块、OpenAI 和 Gemini 批处理提交/轮询、拒绝作为内容策略失败 |
| `packages/ai-image` | OpenAI、Gemini、Meta 和 OpenRouter 服务商：生成、带参考图的多部分编辑、全分辨率目标加蒙版顺序、宽高比映射、安全阻断作为不可重试、无效图像分类、429 retry-after；在 OpenAI 入队令牌上限下的批处理分块和参考图上传 |
| `packages/audio` | 带静音的 WAV 解析/拼接、`trimSilenceWav`、Kokoro 状态、OpenAI/Gemini/ElevenLabs PCM 包装为 24 kHz 单声道 WAV、音色列表 |
| `packages/services` | 凭证加密和轮换（往返、篡改拒绝、`SESSION_SECRET` 派生密钥、双密钥窗口、旧版 v1）、自定义端点 SSRF 阻止、模型列表、确定性合成器（页面/条漫/封面）、章节切片、无密钥时无服务端服务商回退；针对 fake HTTP 的 YouTube 数据 Google 客户端（同意 URL、撤销授权 / 配额 / API 未启用错误、API 密钥与 bearer、报告仅从 Google 的主机下载） |
| `apps/worker` | 视频滚动限幅、Ken Burns 方向、偶数尺寸、SRT 提示格式化、焦点感知平移；`ZipWriter` 输出、一个流式 `addStream` 条目完整落地、ZIP64 记录（在小数据上强制，以及一个越过稀疏 4 GiB 偏移的条目）由 fflate 读回，且在安装了的情况下由 `unzip -t` 和 Python 的 `zipfile` 读回，以及 `extractZip` 拒绝 zip 炸弹；`PdfWriter` 页面、框和标题由 pdf-lib 读回，且其内存在 40 个大页面上保持平稳；CBZ `ComicInfo.xml` 和固定版式 EPUB；一个流式 EPUB 的结构（`mimetype` 最先、存储、无额外字段；容器、每个清单项都存在且列出每个文件、spine 顺序和页面图像）以及 CBZ 页面顺序、安装了的情况下 `unzip -t`、且 `writeBook` 内存在 100 个大页面上保持平稳 |
| `apps/api` | MCP 工具目录格式良好且 `docs/MCP_TOOLS.md` 保持最新；上传的非图像和无法解码的 PNG 被拒绝 |
| `apps/web` | 编辑器裁剪存储的平移和钳制、更新合并、页面标题、AI 密钥选择器默认值、API 客户端请求体编码 |

可选的真实 Kokoro（除非设置了 URL，否则跳过）：
`KOKORO_SMOKE_URL=http://kokoro:8000 bun test packages/audio`。

## 集成（`tests/integration`）

`tests/integration/harness.ts` 启动真实的 Hono 应用和每个队列的真实 BullMQ worker，带一个
每 200 ms 轮询的 `OutboxDispatcher`。每次运行它从
`TEST_DATABASE_URL` 创建一个一次性数据库（`mf_test_<timestamp>`），运行真实的 Drizzle 迁移和 `bootstrapReferenceData()`，
刷新 `TEST_REDIS_URL`（默认 `redis://redis:6379/5`），并把 `ASSET_ROOT`/`TEMP_ROOT` 指向全新的临时目录；拆卸时删除
数据库并移除两个目录。配置固定为 `AI_MOCK_MODE=true`、`TTS_PROVIDER=fake`、
`REGISTRATION_ENABLED=true`（发布的默认值是关闭）和非常高的速率限制。请求通过
`app.request()` 在进程内经由一个 cookie 和 CSRF jar 客户端发出，因此没有任何东西监听端口。

```bash
OM_NETWORK=openmanga_internal ./scripts/bunx.sh env TEST_DATABASE_URL=postgres://openmanga:<pw>@postgres:5432/openmanga bun test tests/integration
```

当环境设置 `STORAGE_DRIVER=s3` 和 `S3_*` 设置时，套件改为针对存储桶运行（对于
MinIO：`S3_ENDPOINT=http://<minio>:9000`、`S3_BUCKET`、`S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY`、
`S3_FORCE_PATH_STYLE=true`）；每次运行用其数据库名作为 `S3_PREFIX`。测试客户端像浏览器一样跟随 `/cdn` 的重定向
到签名 URL，且 `flow.test.ts` 检查重定向本身（过期、内容类型、缓存
生命周期）。CI 也以这种方式运行整个套件，位于 `.github/workflows/ci.yml` 的 `integration-s3` 任务中，
与本地存储运行并行，并在存储单元测试之后，针对一个 MinIO 容器（`pgsty/minio`，一个
社区构建：MinIO 本身不再发布镜像）。

| 规格 | 覆盖内容 |
| --- | --- |
| `flow.test.ts` | 认证（注册、按用户名和邮箱登录、登出、通过开发邮箱重置、CSRF 和认证强制）；生产流程——项目 + 故事、分析 → 审阅 → 应用、参考图生成 → 批准 → 小型派生图、章节规划、版式交换/复制/拆分/重排、提示检查器、使用派生图的分镜生成、带激活/回退的重新生成、带全分辨率目标和蒙版的蒙版编辑、零图像调用嵌字、带估算和进度的批量生成、旁白文本 → TTS → 时间线、视频预览镜头计划、导出（页面 PNG、带 KDP 裁切尺寸的 PDF、整项目 PDF、条漫、页面图像（带章节前缀的名称）、CBZ 和 EPUB；CBZ、EPUB、条漫、旁白、项目 JSON、zip 和代理包）、就绪门、旁白语言和停顿、一致性检查、BYOK 凭证加密/所有权/每次运行选择、带批处理暂停/恢复和队列恢复的预算上限、跨用户资产授权、用量核算、检查所有分镜（先定价、每个有图像的分镜一次检查、已检查的分镜跳过）、YouTube 包文本（写入、可编辑）及其导出在无渲染视频时失败、目标时长预算和采用其页面目标的章节规划、生产预设和项目模板种入新项目、"main only"参考策略下的批量角色参考图、内容策略加固（lint、过期引用、迁移防护、预检）、章节删除、磁盘用量、删除导出和旁白音频、已删除图像和回收站角色、批量地点参考图、视频缩略图、读者链接（页面及其缓存渲染、视频预览及其限定范围的媒体）、把气泡移开面部、复制/搜索/归档/回收站；失败模式（不可重试的服务商错误、不可修复与可修复 JSON、内容策略重试预算和替代任务指针） |
| `import.test.ts` | `zip_package` 往返到另一个用户拥有的新项目、包在额外目录中的 ZIP、带警告的 `project_json` 导入、超过 `IMPORT_MAX_UPLOAD_MB` 的上传被拒绝、包含两个项目的归档、multipart 上传、垃圾文档被拒绝 |
| `video.test.ts` | MP4 长度与旁白匹配、静音页面保持最小时长、连续滚动取景中的部分渲染（`maxDurationMs`）、带章节时间戳打包进 `youtube_package` ZIP 的整项目影片、比其章节渲染更短的页面选择（`pageIds`）、电影项目规划全画幅 16:9 页面并导出 Ken Burns 视频。除非 `ffmpeg` 和 `ffprobe` 在 `PATH` 上，否则跳过 |
| `production.test.ts` | 生产运行：无预算上限时及另一个运行活动时被拒绝、在每个审阅门暂停、然后让一个故事一直跑到已规划、已绘制、已配旁白并已配音且带缩略图的章节；第二次运行跳过或完成每一步而不再次花费。测试自己推进运行（`advanceRun`），而不是等待 API 的定时器；逐项说明每个阶段为何过期（文本修订波及的分镜、图像之后被编辑的规格字段、旁白之后变化的分镜、修订的新段落） |
| `cost-plan.test.ts` | 运行成本计划：在任何东西存在之前的分析和估算参考图、粘贴模式下的文本免费、定价不入队任何东西；未规划章节按目标时长用本地语音音频估算，超过上限时有警告；一次运行后什么都不剩，按本服务器的历史定价，被编辑的分镜只在更新时计入；外部人员被拒绝 |
| `visual-checks.test.ts` | 按方面的视觉检查：只询问已打开（且可判断）的方面；仅标记、关闭、重新生成一次（一次重掷后标记）、重新生成到预算（在花费的预算处和 3 次重掷处停止）；气泡下的人脸被标记且绝不重绘 |
| `agent.test.ts` | 应用内代理：先规划（批准、带反馈退回）、一个等待批准然后继续的调用、一个被拒绝的调用、一个未知工具和另一个项目的 id 作为错误、预算和 25 步限制、取消、运行对其发起者私有 |
| `series.test.ts` | 系列：隐藏的素材库项目、链接到整个素材库并共享其图像的新单集、素材库图像仅对单集成员可见、幕后与同步、生产保留链接角色和外观、按名称采用、拆分、MCP 工具及其项目访问规则、分离、删除防护、清除时移交共享图像 |
| `storage-policy.test.ts` | 存储策略：仅管理员、仅可弃文件（分镜展示的图像、已批准图像和上传保留）、批准策略经过维护等待并在批准时删除（文件和磁盘）、大小限制删除最旧的、超过限制的警告无法释放任何空间、审计条目、以及关闭它清除警告 |
| `shot-variety.test.ts` | 镜头多样性检查：每章发现四个中景平视分镜的运行，并在 health 中报告并链接到 storyboard 筛选器，一旦某个分镜变成特写就消失 |
| `mcp.test.ts` | MCP 发现和认证、工具列表、经 MCP 的粘贴模式流水线、`get_image`、幂等键、scope 和项目限制、审批、令牌撤销、OAuth 2.1（注册、PKCE、刷新轮换、CIMD）、专家输出操作 |
| `batch.test.ts`、`bulk-references.test.ts` | 分镜、文本和参考图的服务商批处理：停放、轮询、按批处理速率摄取、部分失败、不重复提交 |
| `manual-text.test.ts` | 粘贴模式：提示、schema 拒绝、按场景的章节规划、图像问题、无密钥的整条文本流水线 |
| `experts.test.ts` | 内置和自定义专家、项目聊天、图像、粘贴模式回复、流式、输出操作（从关于无项目的聊天产生概念、项目中的前提、大纲和 YouTube 文本、粘贴的提取被其 schema 约束） |
| `pronunciation.test.ts` | 发音词典只改变发送给音色的文本、只重新配音其影响的片段、清除它复用缓存的片段 |
| `narration-qa.test.ts` | 旁白 QA：规则发现被存储、被忽略的保持忽略、AI 检查、只对被标记行的修复在应用前显示、只重新配音变化的片段、重新检查比较、来自真实音频的密度、音频检查（响度报告、发现静音片段、新片段跳过缓存的）、以及粘贴模式的 lint 和修复 |
| `narration-import.test.ts` | 针对替代 Whisper 导入已录制的旁白：把录音切分成它读到的片段（找到一个合并的词、行间的一声咳嗽被排除在两者之外、未读的片段没有音频、上传被删除）、导入的音频在另一个音色下保持当前状态，而“synthesize missing”只配音其余部分、一个片段的音频片段被上传并被文本编辑分离、不可读文件被拒绝、该语言没有旁白 |
| `story-coverage.test.ts` | 故事覆盖度：在应用分析之前被拒绝、被遗漏和被讲了两遍的段落及其源文本跨度和章节、章节占比、以及粘贴模式问题被约束到其部分的每一段 |
| `budget-reservations.test.ts` | 并发项目/服务器预留、结算、取消、重试额度、单任务暂停、未知价格、批处理价格和请求作用域的所有者确认 |
| `snapshots.test.ts` | 章节和批量恢复、撤销、重新规划快照、图像/音频保护、多章节回滚、活动工作和访问防护 |
| `expert-queue.test.ts` | 持久 outbox 回复、全新的 API 路由、并发消息、独立图像任务、重投、取消和重试 |
| `recovery.test.ts`、`tts-race.test.ts` | 任务重投、停滞任务清扫、死亡批处理提交器、永久删除项目、配音时被删除的片段 |
| `continuity.test.ts`、`outfits.test.ts`、`letter-from-plan.test.ts`、`upload-art.test.ts`、`vertical.test.ts`、`vision.test.ts` | 场景连续性、跨章节的服装、来自规划的嵌字、上传的图像、垂直条、图像描述和角色版本 |
| `layers.test.ts` | 分层导出：用独立读取器读回 PSD（组、名称、隐藏参考线、边界、像素），以及分离图层 ZIP（每个文件匹配其清单放置、SVG 嵌字、无文字页面） |
| `panel-shapes.test.ts` | 分镜形状：多边形轮廓通过页面文档保存和读回、带它们渲染页面、少于三个点被拒绝 |
| `layouts.test.ts` | 自定义页面版式：从带形状的页面保存、对其所有者私有、按分镜数应用到页面（添加分镜）、章节和项目（其他保留）、使用项目版式的规划，以及 MCP 工具 |
| `prompt-lab.test.ts` | 漫画项目可以重写的提示；保留头部、数据规则和答案格式并带差异的预览；保存的规划规则被章节规划使用并记录在其任务上；预览和生成中的分镜图像规则；版本切换并重置为内置 |
| `accessibility.test.ts` | 从故事生成的替代文本、手工编写的保持在被锁定分镜上；计入它的检查、两个分镜顺序被打乱的页面、淡而小的嵌字；转录；带无障碍元数据和页面替代文本的 EPUB；读者链接的页面替代文本 |
| `provenance.test.ts` | 章节记录：构建、故事修订、生成分镜的模板和提示哈希、图像和文本模型、带许可说明的上传参考图、内置字体的许可、可读页面；仅在要求时随其文件附带记录的导出 |
| `workers.test.ts` | Admin 列出没有 ffmpeg 的 worker，它留下视频渲染；等待中的渲染显示为无人接手，并指名缺少 ffmpeg 的 worker；一旦有渲染 worker 登记就被覆盖；它们停止时消失 |
| `project-storage.test.ts` | 项目策略按自身存在时长删除较旧的分镜版本，并留下分镜展示的图像；超过其上限时，生成和导出被拒绝；每小时任务删除超过其类型存在时长的导出 |
| `asset-library.test.ts` | 标签、收藏集和收藏项归档资产并按它们和搜索筛选；按角色、来源、模型和日期；*unused* 中较旧的绘制版本、*duplicates* 中同一文件的两个上传；资产的来源（生成的，带其模型）及其分镜；相似的图像，带评分；批量加标签，以及批量回收站跳过活动图像并给出原因；标记复制到复制的项目中 |
| `public-series.test.ts` | 系列读者页面在打开前关闭、不公开列出时地址不可猜测、被占用或格式错误的地址被拒绝；已发布章节可读（页面为翻译语言）而定时章节列出但无页面、来自翻译嵌字的语言、RSS 源只列出已发布内容；社交预览的标签、不公开列出时 `noindex`、关闭时页面消失 |
| `export-targets.test.ts` | 列出的平台目标；导出前 KDP 的页面最小值、WEBTOON Canvas 条漫图像为 800×≤1280、超过三分钟的 Short（同样长度对 TikTok 没有问题）、分镜切分的估算长度；另一种类型的目标和未知目标被拒绝；在限制内具有精确高度的 Canvas 导出，而没有它们时，高于 1280 px 的分镜在结果上报告 |
| `hook-variants.test.ts` | 钩子的分镜和旁白开启预览（其后的影片镜头不变）；为页面切分和未知类型拒绝钩子；带钩子的渲染比同一影片更长、以钩子命名、其标题和头条在结果上、只编码其两个镜头、其旁白是第一个字幕 |
| `vertical-film.test.ts` | 一个 9:16 电影项目大小为 1080×1920，输出 9:16 视频，由 `vertical-shot-planning` 规划，其分镜提示为垂直画幅，提示实验室提供垂直规划器的提示，页面存在后画幅固定（之前可更改），渲染默认 720×1280 |
| `video-edits.test.ts` | 一条指令提出暂停、章节卡、淡出和镜头编辑及其效果，且尚未改变任何东西；应用一个子集并更改卡片标题；另一个项目的任务和外来章节被拒绝；章节卡被绘制、在预览中并在渲染中按正确长度在章节前播放；复制品的卡片跟随其自己的章节 |
| `lettering-translations.test.ts` | 按阅读顺序列出章节的气泡和字幕、翻译（拒绝项目自己的语言）、手工编辑在另一次翻译后保留、另一章的行被拒绝、该版本的页面渲染不同而其他语言回退到原版、变化的原版被标记为过期、以该版本语言进行的页面导出 |
| `compare.test.ts` | 模型比较：一次运行被拒绝、三次运行完成并记录时间和成本而分镜不保留活动图像、运行列为比较版本、选中的被激活、未知运行被拒绝 |
| `duplicates.test.ts` | 重复扫描发现两个分镜上相同的图、一个人物的舞台调度在远处重复以及背景在另一个场景中复用；按图像保留特征 |
| `effects.test.ts` | 漫画效果保存在分镜上（填充默认值）并绘制到页面渲染中、回忆让它变暖；移除它们逐字节恢复渲染；超过六个或未知类型被拒绝 |
| `image-tools.test.ts` | 图像工具：无图像时没有；放大、线稿和板式调色板各自是一个新的活动版本并保留较早的版本；重新打光和扩图作为蒙版编辑（工具的指令、9:16 画布作为目标）；引导图被清理；被锁定的分镜被拒绝 |
| `board.test.ts` | 参考板：图像被上传、标注、重排、从项目添加和移除（图像保留）、另一个项目的图像被拒绝；放到角色、服装、地点状态、道具和样式上作为带自己资产的草稿参考图、另一个项目的版本被拒绝；作为分镜的版式引导图；为一个方面进行描述 |
| `coverage.test.ts` | 为分镜绘制覆盖表；一次选择重新框定它（严格引导、机位设置的取景、规格保留）、三次选择变成紧随其后的新页面，每个机位设置有自己的取景和裁剪；一个分镜两次选择和一个漫画页面六次选择被拒绝；电影项目每个选择得到一页 |
| `directing.test.ts` | 随分镜规格保存的导演信息按名称到达分镜提示中的人物、不在分镜中的人物被排除、保留在规格版本上、错误的值被拒绝 |
| `location-states.test.ts` | 地点状态：由场景的时间词、其章节范围或手动挑选；倒置范围和另一个项目的状态被拒绝；状态参考图从已批准的设计绘制，仅在状态展示处发送；复制复制状态、其参考图和场景的选择；MCP 添加、编辑一个字段、列出 |
| `source-trace.test.ts` | 故事来源：分镜在首次读取时按顺序追踪并覆盖章节文本、一个分镜下的修订只标记它变化（及其规划所依据的文本）且 *Trace again* 清除它、规划追踪每个新分镜 |
| `timeline.test.ts` | 故事时间线：带插入回忆的故事时间顺序、经过时间、从出生算起年龄、一天倒流被标记、重排被检查、其他项目的章节和角色及其他用户被拒绝；圣经状态放在其章节和场景的事件处；提取按天合并应用一次；MCP 读取和添加 |
| `edges.test.ts` | 页面和分镜边缘：页面边缘从设置绘制到纸张上，在页面图像中可见并用 `?cutout=1` 抠出、未知样式被拒绝、分镜自己的边框保留在其画框上，其缺失回退到项目的 |
| `youtube.test.ts` | fake Google 下的 YouTube 数据：通过 fake 同意屏连接（令牌加密、创建触达报告任务、重新连接替换令牌）、同意状态一次性且绑定其账户、被拒绝的同意、上传分页并仅所有者；从上传和粘贴的链接跨频道关联（类型检测、其来源的 Short 或导出、重复和坏链接被拒绝）；项目总计、影片对比 Shorts、按频道和前 48 小时曲线；触达回填只保留已关联视频的行；来自 Analytics 的历史，带已连接视频的拆分和触达，否则来自快照；其他用户什么都看不到，粘贴到别人频道的链接得不到分析数据；快照计划（48 小时内每小时，然后仅在未连接时每日）；保留（30 天后未授权、未关联、30 天未验证）；在 Google 撤销授权；`stats:read` 下的 MCP 工具；断开；通过密钥轮换的频道令牌 |
| `print.test.ts` | 印刷工作流：带目录页、空白左页和书籍元数据的 PDF 内页；同页面上的预检报告和 CMYK 软打样；封面检查和渲染的包绕封面 |

## Mock 场景

`apps/mock-ai/src/server.ts` 提供 `POST /chat/completions` 和 `/v1/chat/completions`（OpenAI 兼容 chat，用于
每个文本服务商）、`POST /v1/images/generations`、`POST /v1/images/edits`、`GET /health`，以及
`POST /__mock/scenario` 和 `POST /__mock/reset`。把 kind 为 `openai_compatible` 的凭证指向
`http://mock-ai:4010/v1`，以无密钥方式执行真实服务商代码。

触发失败的两种方式——排队场景优先于文本中的标记：

```bash
curl -X POST http://mock-ai:4010/__mock/scenario \
  -d '{"target":"image","scenario":"429","times":2}'   # target: text | image | any (default any), times default 1
```

……或在故事或提示中放 `[[mock:<scenario>]]`。场景（`packages/testing/src/mock-media.ts`）：
`429 500 502 503 timeout reset auth quota policy invalid-json fenced-json schema-invalid repairable bad-image slow`。
`policy` 仅影响图像请求；`repairable` 返回一个坏文档，然后向
`json-repair` 调用回显好的那个；`slow` 和 `timeout` 只会延迟。

## 部署冒烟（`scripts/smoke.ts`）

通过 nginx（或公开域名）针对已部署的技术栈运行：路由和 SPA 回退、`/healthz`、`/readyz`、
认证、项目 + 故事、分析、SSE、参考图生成和派生图尺寸（对照 `/api/meta`
`referenceDefaults` 检查）、规划、分镜生成、蒙版编辑、嵌字、**真实本地 Kokoro** 的旁白、
导出（页面 PNG、条漫、PDF、旁白音频、zip 包）、CDN 授权（未认证 401、带变体 200、原始受保护路径 404）和用量核算。

```bash
docker run --rm --network openmanga_edge -v "$PWD":/repo -w /repo oven/bun:1.4-debian bun scripts/smoke.ts http://nginx
```

因为没有服务端服务商密钥，AI 步骤需要一个来源：要么服务器以 `AI_MOCK_MODE=true` 运行，
要么你传入 `SMOKE_API_KEY`（配上 `SMOKE_PROVIDER`，默认 `openai`，可选 `SMOKE_PROVIDER_BASE_URL`），脚本先把它保存为
凭证。两者都没有时，AI 步骤被跳过而不是失败，路由、
认证、SSE 和用量步骤仍会运行。`SMOKE_USER`/`SMOKE_PASSWORD` 登录现有账户而不是注册。
`SMOKE_MOCK_AI_URL` 添加失败块（429 和 503 重试到完成、认证快速失败、格式错误/围栏/
可修复 JSON、内容策略不重试、坏图像、任务取消、未知 Kokoro 音色）。任何失败时退出码非零。

## E2E（Playwright）

`./scripts/e2e.sh <baseUrl> [playwright args]` 从 `deploy/docker/e2e.Dockerfile` 构建 `openmanga-e2e:1`，并针对运行中的技术栈
运行 `tests/e2e` 中的每个规格（对于 `http://nginx`，它会自动加入 `${COMPOSE_PROJECT_NAME:-openmanga}_edge`；
`E2E_NETWORK`、`E2E_OUTPUT_DIR`、`E2E_MOUNT` 和 `E2E_EXTRA_ENV` 覆盖细节）。额外参数传给
Playwright：`./scripts/e2e.sh http://nginx story.spec.ts -g "story bible"` 运行一个测试。`E2E_HTML_REPORT=<dir>`
（通过 `E2E_EXTRA_ENV` 传递）还会写出 Playwright 的 HTML 报告。每个测试在页面或控制台错误时失败
（资源加载、EventSource 和 CSP 噪音被忽略）。

| 规格 | 覆盖内容 |
| --- | --- |
| `snapshots.spec.ts` | 通过 UI 保存章节快照、添加页面后恢复它，然后撤销恢复 |
| `studio.spec.ts` | 注册 → 登出 → 按用户名登录 → 向导（分析、审阅、应用）→ 参考图生成和批准 → 章节规划 → 页面编辑器生成和一个嵌字气泡 → 每个页面渲染 → 生成检查器 → 页面导出完成 → 带软打样的印刷预检报告 → 分层 PSD 导出 |
| `source-trace.spec.ts` | 章节 → *Story source*：一个分镜标记在页面编辑器中打开该分镜，其 *From the story* 链接回章节的源文本 |
| `location-states.spec.ts` | 在地点页面上用其词语添加一个地点状态，然后在场景上手动挑选它 |
| `directing.spec.ts` | Panel 标签 → *Directing*：随规格保存的相机高度和焦点主体到达分镜提示 |
| `coverage.spec.ts` | Panel 标签 → *Coverage sheet*：绘制一个、选择两个机位设置、把它们作为新分镜添加到新页面 |
| `board.spec.ts` | 一个图像被添加到板并标注、用作角色参考图，然后从页面编辑器选为分镜的版式引导图 |
| `image-tools.spec.ts` | Panel 标签 → *Image tools*：放大立即执行、重新打光排队，两个新版本 |
| `effects.spec.ts` | Panel 标签 → *Effects*：速度线被添加和调整、保存在分镜上 |
| `duplicates.spec.ts` | Storyboard → *Near-duplicates*：运行扫描并显示其报告 |
| `compare.spec.ts` | Panel 标签 → *Compare models*：用两个模型绘制，一个被选为分镜的图像 |
| `accessibility.spec.ts` | Panel 标签 → *Alt text* 从建议生成、编写并保存；Health → *Accessibility* 计入它并链接转录 |
| `provenance.spec.ts` | Exports → *Include a provenance record*：页面导出附带 `_provenance.json` 和 `.md` |
| `project-storage.spec.ts` | 项目设置 → *Storage*：一个导出有自己存在时长和上限的策略、保存并再次显示 |
| `asset-library.spec.ts` | *Assets*：一个图像被收藏、批量加标签、按标签筛选，并显示其来源 |
| `public-series.spec.ts` | 系列的 *Reader page* 以某个地址打开，并发布一章；未登录的读者打开它并阅读该章 |
| `export-targets.spec.ts` | Exports → *Export for*：WEBTOON Canvas 设置条漫导出并通过其检查；KDP 设置 PDF 并需要更多页面 |
| `hook-variants.spec.ts` | Exports → *Hook variants*：一个钩子写在两个分镜上、保存并选为开场 |
| `vertical-film.spec.ts` | 向导的 *Narrated vertical video (9:16 shots)*：项目设置显示 9:16 镜头画幅和导出画幅 |
| `video-edits.spec.ts` | *Timing* → *Edit in words*：提出一张卡和淡出、卡片改标题、应用、卡片出现在设置中 |
| `translated-lettering.spec.ts` | 章节 → *Translated lettering*：翻译成西班牙语，一行手工编辑 |
| `prompt-lab.spec.ts` | *Prompt lab*：重写旁白规则、作为差异预览、保存为 v1、然后回到内置 |
| `storage.spec.ts` | 作为 e2e 管理员：一个批准模式、大小限制低于已存储内容的存储策略会在每个页面放置无法关闭的警告；*Review* 打开 Admin → Storage；关闭策略清除它 |
| `story.spec.ts` | 故事圣经（添加固定规则和角色状态、筛选器、带一条提议条目被应用的 *Extract from story*、发现矛盾的一致性检查、规则检查列出每条规则的裁决）；从 Story 页面运行的故事覆盖度；旁白 QA（规则检查、AI 检查、*Fix selected* 显示为差异并应用、Density 标签）；Timing 页面的镜头和长度，并应用一个停留修复；一个发音条目把受影响的旁白音频标记为过期 |
| `video.spec.ts` | 再利用（建议的计划、调整一个轮播选择、编写标题和说明、轮播 ZIP 渲染并在 Exports 上完成）；9:16 Shorts 建议；一个镜头的运镜和 *leave out*；绘制版式引导图、保存并输入其姿势；视频片头卡；读者链接的章节作为视频预览播放 |
| `production.spec.ts` | 带审阅门和关闭渲染的 *Produce*、完成或带警告完成（带未解决列表）、Health 裁决；修订故事后的 *Update production* 在分析审阅处暂停，然后在变化章节处暂停，在那里 *Keep current* 清除它；带“cancel its queued jobs”的 *Stop* 取消该运行等待中的任务 |
| `youtube.spec.ts` | 在 mock 模式下：通过 fake Google 同意屏连接一个频道、从其上传关联一个视频并粘贴另一个、总计和前 48 小时曲线、一个已连接视频的 Analytics 图表带指标切换及其流量来源、取消关联一个视频 |
| `collab.spec.ts` | 一个按用户名受邀的成员在第二个浏览器上下文中接受并看到项目标记为 Shared；一个提及他们的分镜评论到达他们的通知铃铛；新项目向导挑选一个频道档案（音色、发音、片头卡）、显示为 “From profile”、且 *Re-apply profile* 显示变化的音色；一条专家回复变成新项目；通过代理连接发布并解决的一条评论，对其所有者标记为 “MCP · <connection>”、对另一个成员只标记为 “MCP”，旁边是一条标记为 “by hand” 的回复；一个固定在生成图像上、分配给该成员的讨论串，该成员被通知；通过允许评论的读者链接发布的访客评论到达所有者的铃铛 |

`tests/e2e/helpers.ts` 持有共享部件：`watchErrors`、一个用页面的会话和 CSRF cookie 调用 REST API 的
`api(page)` 客户端、`signUp`，以及种子。每个规格文件在 `beforeAll` 中注册自己的用户，并在其测试间
共享一个项目：`seedProducedProject` 通过 API 运行一次生产运行（已分析、已绘制、
已配旁白并已配音；约一分钟，因为 API 按 10 秒定时器推进运行），`seedPlannedProject` 分析并
规划一章（几秒）。设置通过 API 进行；测试的内容通过 UI 进行。失败的测试
重启 worker，后者为其文件其余部分再次播种。注册限制为每地址每小时 10 次，
一次干净的运行注册七个用户：针对同一技术栈的重复本地运行需要清除该计数器（一个新的技术栈，
或在其 Redis 中执行 `redis-cli --scan --pattern 'om:rl:register:*' | xargs redis-cli del`）。整个套件在技术栈启动后约需
五分钟。

它运行所针对的技术栈需要 mock AI 和纯 HTTP cookie：`AI_MOCK_MODE=true`、`AI_MOCK_ALLOW_IN_PRODUCTION=true`
（compose 运行 `NODE_ENV=production`）、`TTS_PROVIDER=fake`、`REGISTRATION_ENABLED=true` 和 `COOKIE_SECURE=false`。
Compose 网络名遵循 `COMPOSE_PROJECT_NAME`（默认 `openmanga`）。对于第二个技术栈，设置不同的
项目名和 `NGINX_PORT`；其网络和卷随后是分开的。E2E 工作流设置唯一的项目
名，`scripts/e2e.sh` 选择该项目的边缘网络和 E2E 镜像。集成测试仍必须使用
一次性技术栈：它们的装置会刷新其 Redis 数据库。

### 不使用 compose 在本地运行 E2E

在运行安装的宿主机上，改为在私有网络上用普通 `docker run` 启动一次性技术栈，
每个容器的 compose 服务名作为其网络别名，以便应用找到 `postgres`、`redis` 和 `nginx`：

```bash
ID=$(date +%s); NET=om-e2e-$ID
docker build -t openmanga-app:e2e-$ID -f deploy/docker/app.Dockerfile .
docker build -t openmanga-nginx:e2e-$ID -f deploy/docker/nginx.Dockerfile .
docker network create $NET
ENV="-e NODE_ENV=production -e DATABASE_URL=postgres://openmanga:pw@postgres:5432/openmanga -e REDIS_URL=redis://redis:6379
 -e SESSION_SECRET=e2e-session-secret-for-a-throwaway-stack-0123 -e COOKIE_SECURE=false -e AI_MOCK_MODE=true
 -e AI_MOCK_ALLOW_IN_PRODUCTION=true -e TTS_PROVIDER=fake -e REGISTRATION_ENABLED=true -e ASSET_ROOT=/data/assets
 -e TEMP_ROOT=/data/tmp -e APP_PUBLIC_URL=http://nginx/app -e API_PUBLIC_URL=http://nginx/api -e CDN_PUBLIC_URL=http://nginx/cdn"
VOLS="-v om-e2e-$ID-assets:/data/assets -v om-e2e-$ID-tmp:/data/tmp"
docker run -d --name om-e2e-$ID-postgres --network $NET --network-alias postgres \
  -e POSTGRES_USER=openmanga -e POSTGRES_PASSWORD=pw -e POSTGRES_DB=openmanga postgres:17-alpine
docker run -d --name om-e2e-$ID-redis --network $NET --network-alias redis redis:7-alpine
until docker exec om-e2e-$ID-postgres pg_isready -U openmanga -d openmanga; do sleep 1; done
docker run --rm --network $NET $ENV $VOLS openmanga-app:e2e-$ID bun apps/api/src/cli/bootstrap.ts
docker run -d --name om-e2e-$ID-api --network $NET --network-alias api $ENV $VOLS openmanga-app:e2e-$ID bun apps/api/src/server.ts
docker run -d --name om-e2e-$ID-worker --network $NET --network-alias worker $ENV $VOLS openmanga-app:e2e-$ID bun apps/worker/src/standby.ts
docker run -d --name om-e2e-$ID-nginx --network $NET --network-alias nginx -e ASSET_CSP_ORIGIN= \
  -v om-e2e-$ID-assets:/data/assets:ro openmanga-nginx:e2e-$ID
until docker exec om-e2e-$ID-nginx wget -qO- http://127.0.0.1/readyz >/dev/null; do sleep 2; done

E2E_NETWORK=$NET ./scripts/e2e.sh http://nginx

docker rm -f om-e2e-$ID-postgres om-e2e-$ID-redis om-e2e-$ID-api om-e2e-$ID-worker om-e2e-$ID-nginx
docker volume rm om-e2e-$ID-assets om-e2e-$ID-tmp; docker network rm $NET
docker rmi openmanga-app:e2e-$ID openmanga-nginx:e2e-$ID
```

规格文件从仓库的 `node_modules` 导入 `@playwright/test`，Playwright 容器挂载它：先运行
`bun install`。

### CI 中的 E2E

`.github/workflows/e2e.yml` 每晚运行（UTC 03:17，针对 `staging`），在触及测试或其运行方式的 pull request 上运行
（`tests/e2e/`、`scripts/e2e.sh`、e2e Dockerfile、工作流），并按需运行：**Actions → E2E → Run
workflow**，或 `gh workflow run e2e.yml --ref <branch>`。GitHub 只有在工作流位于默认分支（`master`）上之后
才提供手动运行和每晚计划。它构建镜像，用上面的设置启动技术栈
（`docker compose up -d --build --wait`），运行 `./scripts/e2e.sh http://nginx`，并总是拆除技术栈。
失败时它上传 `playwright-<run id>`，其中包含 HTML
报告、跟踪和截图（`npx playwright show-trace trace.zip`），以及带每个服务
日志的 `compose.log`。一次运行约需七分钟，其中一分多钟构建和启动技术栈，约五分钟测试，因此
其他 pull request 跳过它。

## CI

`.github/workflows/ci.yml` 在推送到 `main`、`master` 和 `staging` 以及 pull request 时运行，带 `postgres:17-alpine`
和 `redis:7-alpine` 服务：安装（`--frozen-lockfile`）、`bunx biome ci .`、对两个 tsconfig 做类型检查、单元测试、
集成测试（`--timeout 300000`，先安装 ffmpeg 和 DejaVu/Comic Neue 字体）、web 构建，然后构建
应用和 nginx 镜像。第二个任务检查 pull request 中的每个非合并提交都带有匹配的
`Signed-off-by` 行（机器人提交豁免，`staging` → `master` 发布
pull request 中 GitHub 自己的 squash 提交也豁免）。冒烟脚本不在 CI 中运行；E2E 在其自己的工作流中运行（上文）。

`.github/workflows/release.yml` 在 `v*` 标签上，或为现有标签手动构建并推送 `openmanga-app`、`openmanga-nginx`、`openmanga-kokoro` 和
`openmanga-whisper` 到 `ghcr.io/pr0h0/`（仅 linux/amd64；arm64 是
自构建——见 `docs/REQUIREMENTS.md`）。
